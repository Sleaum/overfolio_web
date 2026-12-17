"""Page Admin du propriétaire (ownerpanel) et dernière activité des comptes (accounts/middleware.py)."""
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone

from accounts.middleware import LAST_SEEN_EVERY, touch_last_seen
from accounts.models import Access, GoogleAccount
from billing.models import Subscription

OWNER = "owner@gmail.com"
ENV = {"OWNER_EMAILS": OWNER}
TODAY = timezone.localdate()


def account(email):
    user = get_user_model().objects.create_user(username=f"google-{email}", email=email)
    GoogleAccount.objects.create(user=user, sub=f"sub-{email}", email=email)
    return user


@mock.patch.dict("os.environ", ENV)
@override_settings(ACCESS_EVERYONE_FOR_TESTS=False)
class OwnerAccessTests(TestCase):
    ROUTES = ["/api/owner/summary/", "/api/owner/accounts/"]

    def test_owner_reads_both_routes(self):
        self.client.force_login(account(OWNER))
        for route in self.ROUTES:
            self.assertEqual(self.client.get(route).status_code, 200, route)

    def test_other_signed_in_accounts_are_refused(self):
        member = account("member@gmail.com")
        subscriber = account("paid@gmail.com")
        Subscription.objects.create(user=subscriber, stripe_customer_id="cus_1", status="active")
        free = account("free@gmail.com")
        Access.objects.create(user=free, email="free@gmail.com", status=Access.FREE)
        for user in (member, subscriber, free):
            self.client.force_login(user)
            for route in self.ROUTES:
                response = self.client.get(route)
                self.assertEqual(response.status_code, 403, (user.email, route))
                self.assertEqual(response.json()["code"], "owner_required")

    def test_visitor_without_session_is_refused(self):
        for route in self.ROUTES:
            response = self.client.get(route)
            self.assertEqual(response.status_code, 401, route)
            self.assertEqual(response.json()["code"], "login_required")

    @override_settings(ACCESS_EVERYONE_FOR_TESTS=True)
    def test_closed_even_with_the_test_shortcuts(self):
        self.assertEqual(self.client.get("/api/owner/summary/").status_code, 401)
        self.client.force_login(account("member@gmail.com"))
        self.assertEqual(self.client.get("/api/owner/summary/").status_code, 403)

    def test_disabled_owner_is_refused(self):
        owner = account(OWNER)
        self.client.force_login(owner)
        owner.is_active = False
        owner.save(update_fields=["is_active"])
        self.assertIn(self.client.get("/api/owner/summary/").status_code, (401, 403))

    def test_read_only(self):
        self.client.force_login(account(OWNER))
        for route in self.ROUTES:
            self.assertEqual(self.client.post(route).status_code, 405, route)

    def test_session_tells_the_site_who_is_owner(self):
        self.client.force_login(account(OWNER))
        self.assertTrue(self.client.get("/api/auth/me/").json()["owner"])
        self.client.force_login(account("member@gmail.com"))
        self.assertFalse(self.client.get("/api/auth/me/").json()["owner"])


@mock.patch.dict("os.environ", ENV)
@override_settings(ACCESS_EVERYONE_FOR_TESTS=False)
class HiddenChartsTests(TestCase):
    """Graphiques masqués pour tous : PUT /api/owner/charts/ (propriétaire), lus par tout le site dans /api/auth/me/."""

    def put(self, body):
        return self.client.put("/api/owner/charts/", body, content_type="application/json")

    def test_owner_hides_charts_for_everyone(self):
        self.client.force_login(account(OWNER))
        response = self.put({"hidden": ["wealth-trend", "budget", "wealth-trend", " flow-currency "]})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["hidden"], ["budget", "flow-currency", "wealth-trend"])
        self.client.force_login(account("member@gmail.com"))
        self.assertEqual(self.client.get("/api/auth/me/").json()["hidden_charts"], ["budget", "flow-currency", "wealth-trend"])

    def test_show_everything_again(self):
        self.client.force_login(account(OWNER))
        self.put({"hidden": ["budget"]})
        self.assertEqual(self.put({"hidden": []}).json()["hidden"], [])
        self.assertEqual(self.client.get("/api/auth/me/").json()["hidden_charts"], [])

    def test_nothing_hidden_by_default(self):
        self.assertEqual(self.client.get("/api/auth/me/").json()["hidden_charts"], [])

    def test_invalid_lists_are_refused(self):
        self.client.force_login(account(OWNER))
        for body in ({}, {"hidden": "budget"}, {"hidden": [3]}, {"hidden": [""]}, {"hidden": ["x" * 81]},
                     {"hidden": [f"c{i}" for i in range(201)]}):
            response = self.put(body)
            self.assertEqual(response.status_code, 400, body)
            self.assertEqual(response.json()["code"], "invalid_hidden_list")

    def test_only_the_owner_writes(self):
        self.assertEqual(self.put({"hidden": []}).status_code, 401)
        self.client.force_login(account("member@gmail.com"))
        response = self.put({"hidden": ["budget"]})
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["code"], "owner_required")
        self.client.force_login(account(OWNER))
        self.assertEqual(self.client.get("/api/owner/charts/").status_code, 405)


@mock.patch.dict("os.environ", ENV)
@override_settings(ACCESS_EVERYONE_FOR_TESTS=False)
class HiddenPagesTests(TestCase):
    """Pages masquées pour tous : PUT /api/owner/pages/ (propriétaire), lues par tout le site dans /api/auth/me/."""

    def put(self, body):
        return self.client.put("/api/owner/pages/", body, content_type="application/json")

    def test_owner_hides_pages_for_everyone_even_visitors(self):
        self.client.force_login(account(OWNER))
        response = self.put({"hidden": ["resources-crypto", "simulation-regimes"]})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["hidden"], ["resources-crypto", "simulation-regimes"])
        self.client.logout()  # Resources est ouverte sans compte : la liste vient aussi sans session
        self.assertEqual(self.client.get("/api/auth/me/").json()["hidden_pages"], ["resources-crypto", "simulation-regimes"])

    def test_pages_and_charts_are_separate(self):
        self.client.force_login(account(OWNER))
        self.put({"hidden": ["models-target"]})
        me = self.client.get("/api/auth/me/").json()
        self.assertEqual((me["hidden_pages"], me["hidden_charts"]), (["models-target"], []))

    def test_invalid_list_is_refused(self):
        self.client.force_login(account(OWNER))
        response = self.put({"hidden": "models-target"})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "invalid_hidden_list")

    def test_only_the_owner_writes(self):
        self.assertEqual(self.put({"hidden": []}).status_code, 401)
        self.client.force_login(account("member@gmail.com"))
        self.assertEqual(self.put({"hidden": []}).json()["code"], "owner_required")


@mock.patch.dict("os.environ", ENV)
@override_settings(ACCESS_EVERYONE_FOR_TESTS=False)
class SummaryTests(TestCase):
    def setUp(self):
        self.owner = account(OWNER)
        account("member@gmail.com")
        Access.objects.create(user=account("free@gmail.com"), email="free@gmail.com", status=Access.FREE)
        expired = account("expired@gmail.com")
        Access.objects.create(user=expired, email="expired@gmail.com", status=Access.FREE, until=TODAY - timedelta(days=1))
        Access.objects.create(user=account("blocked@gmail.com"), email="blocked@gmail.com", status=Access.BLOCKED)
        Subscription.objects.create(user=account("paid@gmail.com"), stripe_customer_id="cus_1", status="active")
        Subscription.objects.create(user=account("trial@gmail.com"), stripe_customer_id="cus_2", status="trialing")
        Subscription.objects.create(user=account("gone@gmail.com"), stripe_customer_id="cus_3", status="canceled")
        Subscription.objects.create(user=account("started@gmail.com"), stripe_customer_id="cus_4")  # sans statut
        disabled = account("disabled@gmail.com")
        disabled.is_active = False
        disabled.save(update_fields=["is_active"])
        get_user_model().objects.create_user(username="admin-local")  # sans compte Google : pas compté

    def get(self):
        self.client.force_login(self.owner)
        return self.client.get("/api/owner/summary/").json()

    def test_accounts_by_access(self):
        body = self.get()
        self.assertEqual(
            body["by_access"],
            {"owner": 1, "free": 1, "subscriber": 2, "member": 4, "blocked": 1, "disabled": 1},
        )
        self.assertEqual(body["accounts"], 10)

    def test_subscriptions_by_stripe_status(self):
        self.assertEqual(self.get()["subscriptions"], {"active": 1, "canceled": 1, "trialing": 1})

    def test_signed_in_sessions_and_recent_activity(self):
        now = timezone.now()
        GoogleAccount.objects.filter(email="member@gmail.com").update(last_seen=now - timedelta(minutes=2))
        GoogleAccount.objects.filter(email="paid@gmail.com").update(last_seen=now - timedelta(hours=3))
        GoogleAccount.objects.filter(email="free@gmail.com").update(last_seen=now - timedelta(days=2))
        body = self.get()  # la requête du propriétaire compte : il vient d'être actif
        self.assertEqual(body["active_5_min"], 2)
        self.assertEqual(body["active_24_h"], 3)
        self.assertEqual(body["sessions"], 1)

    def test_monitoring_links(self):
        self.assertEqual(self.get()["monitoring"], {"grafana": None, "prometheus": None})
        env = {"GRAFANA_URL": "https://grafana.example.org", "PROMETHEUS_URL": "http://localhost:9090"}
        with mock.patch.dict("os.environ", env):
            self.assertEqual(self.get()["monitoring"], {"grafana": env["GRAFANA_URL"], "prometheus": env["PROMETHEUS_URL"]})
        with mock.patch.dict("os.environ", {"PROMETHEUS_URL": "http://localhost:9090"}):
            self.assertEqual(self.get()["monitoring"], {"grafana": None, "prometheus": None})  # sans Grafana : rien
        with mock.patch.dict("os.environ", {"GRAFANA_URL": "javascript:alert(1)"}):
            self.assertIsNone(self.get()["monitoring"]["grafana"])


@mock.patch.dict("os.environ", ENV)
@override_settings(ACCESS_EVERYONE_FOR_TESTS=False)
class AccountListTests(TestCase):
    def setUp(self):
        self.owner = account(OWNER)
        for name in ("carol", "alice", "bob", "dave"):
            account(f"{name}@gmail.com")
        self.client.force_login(self.owner)

    def get(self, query=""):
        return self.client.get(f"/api/owner/accounts/{query}")

    def emails(self, query=""):
        return [row["email"] for row in self.get(query).json()["results"]]

    def test_pages(self):
        first = self.get("?page_size=2").json()
        self.assertEqual((first["count"], first["pages"], first["page"]), (5, 3, 1))
        self.assertEqual([row["email"] for row in first["results"]], ["alice@gmail.com", "bob@gmail.com"])
        self.assertEqual(self.emails("?page_size=2&page=3"), [OWNER])
        self.assertEqual(self.get("?page_size=2&page=9").json()["page"], 3)  # au-delà : la dernière page

    def test_sort_and_search_by_address(self):
        self.assertEqual(self.emails("?sort=-email")[:2], [OWNER, "dave@gmail.com"])
        self.assertEqual(self.emails("?q=CAROL"), ["carol@gmail.com"])
        self.assertEqual(self.emails("?q=nobody"), [])

    def test_sort_by_last_seen_puts_never_seen_last(self):
        now = timezone.now()
        GoogleAccount.objects.filter(email="bob@gmail.com").update(last_seen=now - timedelta(hours=1))
        GoogleAccount.objects.filter(email="dave@gmail.com").update(last_seen=now - timedelta(days=1))
        self.assertEqual(self.emails("?sort=-last_seen")[:3], [OWNER, "bob@gmail.com", "dave@gmail.com"])
        self.assertEqual(self.emails("?sort=last_seen")[:3], ["dave@gmail.com", "bob@gmail.com", OWNER])

    def test_row_content_without_stripe_identifiers(self):
        end = timezone.now() + timedelta(days=200)
        user = get_user_model().objects.get(email="alice@gmail.com")
        Subscription.objects.create(
            user=user, stripe_customer_id="cus_secret", stripe_subscription_id="sub_secret", status="active",
            current_period_end=end, cancel_at_period_end=True,
        )
        response = self.get("?q=alice")
        row = response.json()["results"][0]
        self.assertEqual(row["access"], "subscriber")
        self.assertEqual(row["subscription"], {"status": "active", "current_period_end": end.isoformat(), "cancel_at_period_end": True})
        self.assertIsNotNone(row["created_at"])
        self.assertNotIn(b"cus_secret", response.content)
        self.assertNotIn(b"sub_secret", response.content)

    def test_free_access_end_date(self):
        user = get_user_model().objects.get(email="bob@gmail.com")
        Access.objects.create(user=user, email="bob@gmail.com", status=Access.FREE, until=TODAY + timedelta(days=30))
        row = self.get("?q=bob").json()["results"][0]
        self.assertEqual((row["access"], row["free_until"]), ("free", (TODAY + timedelta(days=30)).isoformat()))

    def test_invalid_parameters(self):
        for query, code in [("?sort=name", "invalid_sort"), ("?page=0", "invalid_page"), ("?page=x", "invalid_page"), ("?page_size=500", "invalid_page")]:
            response = self.get(query)
            self.assertEqual(response.status_code, 400, query)
            self.assertEqual(response.json()["code"], code, query)


class LastSeenTests(TestCase):
    def setUp(self):
        self.user = account("alice@gmail.com")

    def last_seen(self):
        return GoogleAccount.objects.get(user=self.user).last_seen

    def test_first_request_writes_the_date(self):
        self.client.force_login(self.user)
        self.client.get("/api/auth/me/")
        self.assertIsNotNone(self.last_seen())

    def test_at_most_one_write_per_minute(self):
        self.client.force_login(self.user)
        recent = timezone.now() - timedelta(seconds=30)
        GoogleAccount.objects.filter(user=self.user).update(last_seen=recent)
        self.client.get("/api/auth/me/")
        self.assertEqual(self.last_seen(), recent)  # moins d'une minute : rien d'écrit
        old = timezone.now() - LAST_SEEN_EVERY - timedelta(seconds=1)
        GoogleAccount.objects.filter(user=self.user).update(last_seen=old)
        self.client.get("/api/auth/me/")
        self.assertGreater(self.last_seen(), old)

    def test_no_write_query_inside_the_minute(self):
        user = get_user_model().objects.select_related("google_account").get(pk=self.user.pk)
        now = timezone.now()
        self.assertTrue(touch_last_seen(user, now))
        with self.assertNumQueries(0):
            self.assertFalse(touch_last_seen(user, now + timedelta(seconds=59)))
        self.assertTrue(touch_last_seen(user, now + LAST_SEEN_EVERY))

    def test_account_updated_at_does_not_change(self):
        before = GoogleAccount.objects.get(user=self.user).updated_at
        self.client.force_login(self.user)
        self.client.get("/api/auth/me/")
        self.assertEqual(GoogleAccount.objects.get(user=self.user).updated_at, before)

    def test_visitor_and_account_without_google(self):
        self.client.get("/api/auth/me/")
        self.assertIsNone(self.last_seen())
        self.assertFalse(touch_last_seen(get_user_model().objects.create_user(username="admin-local")))
        self.assertFalse(touch_last_seen(None))
