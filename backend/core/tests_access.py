"""
Droits d'accès (core/access.py) : propriétaire, accès gratuit, blocage, décisions en attente, connexion ;
commande `manage.py access` ; migration de l'ancienne liste ALLOWED_EMAILS.
"""
import importlib
import io
from datetime import timedelta
from unittest import mock

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.core.checks import run_checks
from django.core.management import CommandError, call_command
from django.test import TestCase, override_settings
from django.utils import timezone

from accounts.models import Access, AccessLog, GoogleAccount
from accounts.tests import CLAIMS, ENV, GoogleLoginTests
from core.access import FULL, MEMBER, NONE, level_of
from googlesheet.models import SheetConfig, SheetTable
from profiles.models import Profile

# Routes de l'API (GET) qui exigent un compte ; les routes de connexion restent ouvertes
PROTECTED = ["/api/data/", "/api/data/history/", "/api/sheet-config/", "/api/sheet-config/tabs/", "/api/profile/", "/api/fx/currencies/"]
TODAY = timezone.localdate()


def account(email="alice@gmail.com", sub=None):
    user = get_user_model().objects.create_user(username=f"google-{email}", email=email)
    GoogleAccount.objects.create(user=user, sub=sub or f"sub-{email}", email=email)
    return user


def free(user=None, email="", until=None):
    return Access.objects.create(user=user, email=email or (user.email if user else ""), status=Access.FREE, until=until)


def blocked(user=None, email=""):
    return Access.objects.create(user=user, email=email or (user.email if user else ""), status=Access.BLOCKED)


@override_settings(ACCESS_EVERYONE_FOR_TESTS=False)
class LevelTests(TestCase):
    def test_member_without_decision(self):
        self.assertEqual(level_of(account()), MEMBER)

    @mock.patch.dict("os.environ", {"OWNER_EMAILS": "Alice@Gmail.com"})
    def test_owner_has_full_access_and_cannot_be_blocked(self):
        user = account("alice@gmail.com")
        blocked(user)
        self.assertEqual(level_of(user), FULL)

    @mock.patch.dict("os.environ", {"OWNER_EMAILS": "*"})
    def test_star_is_not_an_owner(self):
        self.assertEqual(level_of(account()), MEMBER)

    def test_free_access_until_its_last_day(self):
        user = account()
        access = free(user, until=TODAY)
        self.assertEqual(level_of(user), FULL)
        access.until = TODAY - timedelta(days=1)
        access.save()
        self.assertEqual(level_of(user), MEMBER)

    def test_blocked_and_inactive(self):
        user = account()
        blocked(user)
        self.assertEqual(level_of(user), NONE)
        other = account("bob@gmail.com")
        other.is_active = False
        other.save()
        self.assertEqual(level_of(other), NONE)


@override_settings(ACCESS_EVERYONE_FOR_TESTS=False)
class SubscriptionOptionalTests(TestCase):
    """SUBSCRIPTION_REQUIRED du .env : True (défaut) comme avant ; False, tout compte connecté a l'accès complet."""

    def test_default_and_true_keep_the_subscription(self):
        user = account()
        self.assertEqual(level_of(user), MEMBER)
        with mock.patch.dict("os.environ", {"SUBSCRIPTION_REQUIRED": "True"}):
            self.assertEqual(level_of(user), MEMBER)

    @mock.patch.dict("os.environ", {"SUBSCRIPTION_REQUIRED": "False"})
    def test_false_gives_full_access_to_every_signed_in_account(self):
        user = account()
        self.assertEqual(level_of(user), FULL)
        self.client.force_login(user)
        response = self.client.get("/api/data/history/")
        self.assertNotEqual(response.status_code, 402, response.content[:120])
        self.assertEqual(self.client.get("/api/auth/me/").json()["level"], FULL)

    @mock.patch.dict("os.environ", {"SUBSCRIPTION_REQUIRED": "false"})
    def test_false_keeps_blocked_accounts_and_visitors_out(self):
        user = account()
        blocked(user)
        self.assertEqual(level_of(user), NONE)
        self.assertEqual(self.client.get("/api/data/history/").status_code, 401)


@override_settings(ACCESS_EVERYONE_FOR_TESTS=False)
class ApiAccessTests(TestCase):
    def test_every_route_refuses_visitors_with_401(self):
        for url in PROTECTED:
            response = self.client.get(url)
            self.assertEqual(response.status_code, 401, url)
            self.assertEqual(response.json()["code"], "login_required", url)
        self.assertEqual(self.client.post("/api/data/sync/").status_code, 401)

    def test_login_routes_stay_open(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)
        self.assertEqual(self.client.post("/api/auth/logout/").status_code, 200)
        self.assertEqual(self.client.get("/api/auth/google/start/").status_code, 302)

    def test_free_access_gets_in(self):
        user = account()
        free(user)
        self.client.force_login(user)
        self.assertEqual(self.client.get("/api/profile/").status_code, 200)

    def test_member_gets_the_googlesheet_page_and_402_elsewhere(self):
        """Membre : tout ce dont la page GoogleSheet a besoin, et 402 subscription_required pour le reste."""
        self.client.force_login(account())
        open_to_members = [
            ("get", "/api/sheet-config/"),
            ("get", "/api/sheet-config/tabs/"),
            ("get", "/api/data/"),
            ("get", "/api/data/portfolio/?values=raw"),
            ("post", "/api/data/sync/"),
            ("post", "/api/data/portfolio/sync/"),
            ("get", "/api/profile/"),
            ("get", "/api/fx/currencies/"),
            ("get", "/api/auth/google/picker-token/"),
            ("post", "/api/auth/google/drive/revoke/"),
        ]
        for method, url in open_to_members:
            response = getattr(self.client, method)(url)
            self.assertNotIn(response.status_code, (401, 402, 403), f"{method} {url} : {response.content[:120]}")
        for url in ("/api/data/history/", "/api/data/portfolio/", "/api/data/portfolio/?values=clean"):
            response = self.client.get(url)
            self.assertEqual(response.status_code, 402, url)
            self.assertEqual(response.json()["code"], "subscription_required", url)

    def test_me_tells_the_level(self):
        user = account()
        self.client.force_login(user)
        self.assertEqual(self.client.get("/api/auth/me/").json()["level"], MEMBER)
        free(user)
        self.assertEqual(self.client.get("/api/auth/me/").json()["level"], FULL)

    def test_blocking_cuts_an_open_session_at_the_next_request(self):
        user = account()
        access = free(user)
        self.client.force_login(user)
        self.assertEqual(self.client.get("/api/profile/").status_code, 200)
        access.status = Access.BLOCKED
        access.save()
        response = self.client.get("/api/profile/")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["code"], "account_blocked")


@override_settings(ACCESS_EVERYONE_FOR_TESTS=False)
@mock.patch.dict("os.environ", ENV, clear=False)
class SignInTests(TestCase):
    login_as = GoogleLoginTests.login_as
    start = GoogleLoginTests.start

    def test_unknown_address_is_refused_without_creating_an_account(self):
        response = self.login_as(CLAIMS)
        self.assertEqual(response["Location"], "/newpage?error=email_not_allowed")
        self.assertFalse(GoogleAccount.objects.exists())
        self.assertFalse(self.client.get("/api/auth/me/").json()["authenticated"])

    @mock.patch.dict("os.environ", {"OWNER_EMAILS": "alice@gmail.com"})
    def test_owner_signs_in(self):
        self.assertEqual(self.login_as(CLAIMS)["Location"], "/graphiques")
        self.assertEqual(self.client.get("/api/profile/").status_code, 200)

    def test_pending_free_access_is_claimed_at_first_sign_in(self):
        free(email="alice@gmail.com")
        self.assertEqual(self.login_as(CLAIMS)["Location"], "/graphiques")
        access = Access.objects.get()
        self.assertEqual(access.user, GoogleAccount.objects.get().user)
        self.assertTrue(AccessLog.objects.filter(action=AccessLog.CLAIM, email="alice@gmail.com").exists())
        self.assertEqual(self.client.get("/api/profile/").status_code, 200)

    def test_pending_block_refuses_the_first_sign_in(self):
        blocked(email="alice@gmail.com")
        self.assertEqual(self.login_as(CLAIMS)["Location"], "/newpage?error=account_blocked")
        self.assertFalse(GoogleAccount.objects.exists())

    def test_blocked_account_cannot_sign_in_again(self):
        user = account("alice@gmail.com", sub=CLAIMS["sub"])
        blocked(user)
        self.assertEqual(self.login_as(CLAIMS)["Location"], "/newpage?error=account_blocked")

    def test_expired_free_access_is_refused(self):
        user = account("alice@gmail.com", sub=CLAIMS["sub"])
        free(user, until=TODAY - timedelta(days=1))
        self.assertEqual(self.login_as(CLAIMS)["Location"], "/newpage?error=email_not_allowed")

    @mock.patch.dict("os.environ", {"OPEN_SIGNUP": "True"})
    def test_open_signup_lets_any_google_account_in_as_member(self):
        self.assertEqual(self.login_as(CLAIMS)["Location"], "/graphiques")
        self.assertEqual(level_of(GoogleAccount.objects.get().user), MEMBER)
        self.assertEqual(self.client.get("/api/sheet-config/").status_code, 200)
        self.assertEqual(self.client.get("/api/data/history/").status_code, 402)

    @mock.patch.dict("os.environ", {"OPEN_SIGNUP": "True"})
    def test_open_signup_still_refuses_blocked_accounts(self):
        blocked(email="alice@gmail.com")
        self.assertEqual(self.login_as(CLAIMS)["Location"], "/newpage?error=account_blocked")

    def test_a_new_address_does_not_inherit_another_accounts_access(self):
        """Le compte est retrouvé par « sub » : une autre personne qui reprend l'adresse n'a pas l'accès du compte."""
        user = account("alice@gmail.com", sub="sub-ancien")
        free(user)
        self.assertEqual(self.login_as({**CLAIMS, "sub": "sub-nouveau"})["Location"], "/newpage?error=email_not_allowed")


@override_settings(ACCESS_EVERYONE_FOR_TESTS=False)
class AccessCommandTests(TestCase):
    def run_command(self, *args, answer=""):
        out = io.StringIO()
        with mock.patch("builtins.input", return_value=answer):
            call_command("access", *args, stdout=out)
        return out.getvalue()

    def test_grant_to_an_existing_account_then_revoke(self):
        user = account()
        until = (TODAY + timedelta(days=30)).isoformat()
        self.run_command("grant", "Alice@Gmail.com", "--until", until, "--note", "bêta")
        access = Access.objects.get(user=user)
        self.assertEqual((access.status, access.until.isoformat(), access.note), (Access.FREE, until, "bêta"))
        self.assertEqual(level_of(user), FULL)
        self.run_command("revoke", "alice@gmail.com")
        self.assertFalse(Access.objects.exists())
        self.assertEqual(level_of(user), MEMBER)
        self.assertEqual(list(AccessLog.objects.values_list("action", flat=True)), [AccessLog.REVOKE, AccessLog.GRANT])

    def test_grant_to_an_address_that_never_signed_in_waits(self):
        self.run_command("grant", "nouveau@gmail.com")
        access = Access.objects.get()
        self.assertIsNone(access.user)
        self.assertEqual(access.email, "nouveau@gmail.com")
        self.assertRegex(self.run_command("list"), r"En attente de première connexion \(1\)\n  nouveau@gmail.com\s+accès gratuit")

    def test_invalid_input(self):
        for args in (["grant", "pas-une-adresse"], ["grant", "a@b.fr", "--until", "demain"], ["grant", "a@b.fr", "--until", "2000-01-01"], ["revoke", "a@b.fr"], ["unblock", "a@b.fr"]):
            with self.assertRaises(CommandError, msg=args):
                self.run_command(*args)

    def test_block_closes_sessions_and_unblock(self):
        user = account()
        free(user)
        self.client.force_login(user)
        self.assertIn("1 session", self.run_command("block", "alice@gmail.com", "--note", "abus"))
        self.assertEqual(level_of(user), NONE)
        self.assertFalse(self.client.get("/api/auth/me/").json()["authenticated"])
        with self.assertRaises(CommandError):
            self.run_command("grant", "alice@gmail.com")  # bloqué : débloquer d'abord
        self.run_command("unblock", "alice@gmail.com")
        self.assertEqual(level_of(user), MEMBER)

    @mock.patch.dict("os.environ", {"OWNER_EMAILS": "alice@gmail.com"})
    def test_owner_cannot_be_blocked_or_deleted(self):
        account()
        with self.assertRaises(CommandError):
            self.run_command("block", "alice@gmail.com")
        with self.assertRaises(CommandError):
            self.run_command("delete", "alice@gmail.com", "--noinput")

    def test_list_shows_levels_and_origins(self):
        free(account("alice@gmail.com"), until=TODAY + timedelta(days=5))
        account("bob@gmail.com")
        output = self.run_command("list")
        self.assertRegex(output, r"alice@gmail.com\s+complet\s+accès gratuit jusqu'au")
        self.assertRegex(output, r"bob@gmail.com\s+membre")

    def test_log_shows_history(self):
        self.run_command("grant", "alice@gmail.com", "--note", "ami")
        output = self.run_command("log", "alice@gmail.com")
        self.assertIn("accès gratuit accordé", output)
        self.assertIn("ami", output)

    @mock.patch("accounts.drive.revoke")
    def test_delete_removes_the_account_and_its_data_after_confirmation(self, revoke):
        user = account()
        free(user)
        SheetConfig.objects.create(user=user, sheet_id="x")
        SheetTable.objects.create(user=user, name="portfolio", columns=[], row_count=0)
        Profile.objects.get_or_create(user=user)
        self.assertIn("Annulé", self.run_command("delete", "alice@gmail.com", answer="non"))
        self.assertTrue(get_user_model().objects.filter(pk=user.pk).exists())
        self.run_command("delete", "alice@gmail.com", answer="oui")
        revoke.assert_called_once()
        self.assertFalse(get_user_model().objects.filter(pk=user.pk).exists())
        for model in (GoogleAccount, Access, SheetConfig, SheetTable):
            self.assertFalse(model.objects.exists(), model.__name__)
        self.assertFalse(Profile.objects.filter(user__isnull=False).exists())
        self.assertFalse(AccessLog.objects.exclude(email="").exists())  # plus aucune adresse dans l'historique
        self.assertTrue(AccessLog.objects.filter(action=AccessLog.DELETE).exists())


class AllowedEmailsMigrationTests(TestCase):
    migration = importlib.import_module("accounts.migrations.0003_droits")

    def run_migration(self, value):
        with mock.patch.dict("os.environ", {"ALLOWED_EMAILS": value}):
            self.migration.import_allowed_emails(django_apps, None)

    def test_addresses_become_free_accesses(self):
        user = account("alice@gmail.com")
        self.run_migration("Alice@Gmail.com, bob@gmail.com, *")
        self.assertEqual(Access.objects.get(user=user).status, Access.FREE)
        pending = Access.objects.get(user__isnull=True)
        self.assertEqual((pending.email, pending.status), ("bob@gmail.com", Access.FREE))
        self.assertEqual(AccessLog.objects.filter(origin=AccessLog.MIGRATION).count(), 2)
        self.run_migration("alice@gmail.com, bob@gmail.com")  # rejouée : rien en double
        self.assertEqual(Access.objects.count(), 2)

    def test_check_warns_while_the_variable_is_still_set(self):
        with mock.patch.dict("os.environ", {"ALLOWED_EMAILS": "alice@gmail.com"}):
            self.assertIn("overfolio.W001", [message.id for message in run_checks()])
        with mock.patch.dict("os.environ", {"ALLOWED_EMAILS": ""}):
            self.assertNotIn("overfolio.W001", [message.id for message in run_checks()])
