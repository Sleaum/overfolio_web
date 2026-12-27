"""Feuilles de démo : profils (profiles.py), tables écrites en base (services.py), API /api/demo/ (views.py)."""
import datetime
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings

from rest_framework.throttling import SimpleRateThrottle

from core.tests_access import account
from googlesheet.models import SheetTable
from googlesheet.schema import ASSETS, INVESTED, LIABILITIES, normalize_rows, table_schema
from fx.ecb import Update
from profiles.models import Profile

from .profiles import PROFILES, TABS, build_tables, find_profile, month_starts, summary
from .services import demo_owner, is_demo_user, source_of

TODAY = datetime.date(2026, 12, 4)
NO_RATES = mock.patch("wealth.currencies.update_rates", return_value=Update())


class ProfileTests(TestCase):
    def test_month_starts_end_with_the_current_month(self):
        self.assertEqual(
            month_starts(datetime.date(2026, 2, 17), 3),
            [datetime.date(2025, 12, 1), datetime.date(2026, 1, 1), datetime.date(2026, 2, 1)],
        )

    def test_every_tab_uses_known_columns_only(self):
        for profile in PROFILES:
            for name, (columns, rows) in build_tables(profile, TODAY).items():
                with self.subTest(profile=profile.id, tab=name):
                    known = {column.name for column in table_schema(name)}
                    self.assertEqual(set(columns) - known, set())
                    normalized = normalize_rows(name, columns, rows)
                    self.assertEqual(normalized.invalid_cells, 0)
                    self.assertTrue(rows)

    def test_portfolio_is_the_last_month_of_history(self):
        for profile in PROFILES:
            tables = build_tables(profile, TODAY)
            _, portfolio = tables["portfolio"]
            _, history = tables["history"]
            last = [row for row in history if row["Date"] == "2026-12-01"]
            with self.subTest(profile=profile.id):
                self.assertEqual(len(history), profile.months * len(profile.lines))
                self.assertEqual({row["Date"] for row in portfolio}, {"2026-12-04"})
                self.assertEqual([row[ASSETS] for row in portfolio], [row[ASSETS] for row in last])
                self.assertEqual([row[LIABILITIES] for row in portfolio], [row[LIABILITIES] for row in last])

    def test_debts_are_negative_and_shrink(self):
        _, history = build_tables(find_profile("family"), TODAY)["history"]
        mortgage = [row[LIABILITIES] for row in history if row["Instrument"] == "Mortgage"]
        self.assertTrue(all(value < 0 for value in mortgage))
        self.assertLess(mortgage[0], mortgage[-1])  # -215 000 au départ, moins à la fin
        self.assertTrue(all(row[ASSETS] is None for row in history if row["Instrument"] == "Mortgage"))

    def test_inout_counts_purchases_and_repayments(self):
        tables = build_tables(find_profile("family"), TODAY)
        _, inout = tables["inout"]
        self.assertEqual(len(inout), find_profile("family").months - 1)  # pas de versement au premier relevé
        self.assertTrue(all(row["In"] > 850 + 350 for row in inout))  # au moins le capital remboursé des deux prêts

    def test_portfolio_gives_the_invested_amount(self):
        tables = build_tables(find_profile("family"), TODAY)
        columns, portfolio = tables["portfolio"]
        self.assertIn(INVESTED, columns)
        self.assertNotIn(INVESTED, tables["history"][0])
        for row in portfolio:
            with self.subTest(line=row["Instrument"]):
                if row[ASSETS] is None:
                    self.assertIsNone(row[INVESTED])  # une dette n'a pas de montant investi
                else:
                    self.assertGreater(row[INVESTED], 0)
        # Des parts achetées chaque mois à des prix qui montent : investi < valeur sur l'ETF
        etf = next(row for row in portfolio if row["Sub Asset"] == "ETF")
        self.assertLess(etf[INVESTED], etf[ASSETS])

    def test_loans_give_rate_payment_and_end_date(self):
        _, portfolio = build_tables(find_profile("family"), TODAY)["portfolio"]
        mortgage = next(row for row in portfolio if row["Instrument"] == "Mortgage")
        remaining = -mortgage[LIABILITIES]
        self.assertEqual(mortgage["Rate"], 1.6)
        self.assertEqual(mortgage["Payment"], round(850 + remaining * 1.6 / 100 / 12))
        self.assertGreater(mortgage["End Date"], "2040-01-01")  # ~ 165 000 € à 850 € par mois
        etf = next(row for row in portfolio if row["Sub Asset"] == "ETF")
        self.assertEqual((etf["Rate"], etf["Payment"], etf["End Date"]), (None, None, None))

    def test_envelopes_tab_gives_opening_and_contributions(self):
        tables = build_tables(find_profile("family"), TODAY)
        columns, envelopes = tables["envelopes"]
        self.assertEqual(columns, ["Envelope", "Opened", "Contributions"])
        _, portfolio = tables["portfolio"]
        names = {row["Envelope"] for row in portfolio if row["Envelope"]}
        self.assertEqual({row["Envelope"] for row in envelopes}, names)
        for row in envelopes:
            invested = sum(line[INVESTED] for line in portfolio if line["Envelope"] == row["Envelope"])
            self.assertEqual(row["Contributions"], round(invested))
            # Ouverte au premier relevé ou avant (assurance vie : 9 ans plus tôt, sa date clé des 8 ans est passée)
            self.assertLessEqual(row["Opened"], month_starts(TODAY, find_profile("family").months)[0].isoformat())
        opened = {row["Envelope"]: row["Opened"] for row in envelopes}
        start = month_starts(TODAY, find_profile("family").months)[0]
        self.assertEqual(opened["Assurance vie"], start.replace(year=start.year - 9).isoformat())
        self.assertEqual(opened["PER"], start.isoformat())

    def test_income_tab_gives_rents_dividends_and_interest(self):
        columns, rows = build_tables(find_profile("fire"), TODAY)["income"]
        self.assertEqual(columns, ["Date", "Type", "Instrument", "Envelope", "Amount"])
        self.assertEqual({row["Type"] for row in rows}, {"Rent", "Dividend", "Interest"})
        self.assertEqual([row["Date"] for row in rows], sorted(row["Date"] for row in rows))
        self.assertTrue(all(row["Amount"] > 0 for row in rows))
        # Loyer chaque mois sauf le premier relevé ; intérêts du livret en décembre seulement
        rents = [row for row in rows if row["Type"] == "Rent"]
        self.assertEqual(len(rents), find_profile("fire").months - 1)
        self.assertTrue(all(row["Date"][5:7] == "12" for row in rows if row["Type"] == "Interest"))
        # Pas de revenu pour une dette ni pour les ETF capitalisants
        instruments = {row["Instrument"] for row in rows}
        self.assertNotIn("Rental mortgage", instruments)
        self.assertNotIn("ETF MSCI World", instruments)

    def test_fees_of_funds_in_portfolio(self):
        columns, rows = build_tables(find_profile("fire"), TODAY)["portfolio"]
        self.assertIn("Fees", columns)
        fees = {row["Instrument"]: row["Fees"] for row in rows}
        self.assertEqual(fees["ETF MSCI World"], 0.2)
        self.assertEqual(fees["ETF S&P 500"], 0.07)
        self.assertIsNone(fees["Livret A"])
        self.assertIsNone(fees["Rental mortgage"])

    def test_stock_attributes_only_for_the_stock_picker(self):
        picker, _ = build_tables(find_profile("picker"), TODAY)["portfolio"]
        starter, _ = build_tables(find_profile("starter"), TODAY)["portfolio"]
        self.assertIn("Sector", picker)
        self.assertNotIn("Sector", starter)

    def test_budget_balances(self):
        """Ce qui entre dans un poste en ressort : les montants de chaque profil se tiennent."""
        for profile in PROFILES:
            flows = profile.budget
            inside = {target: 0.0 for _, target, _ in flows}
            outside = {source: 0.0 for source, _, _ in flows}
            for source, target, value in flows:
                inside[target] += value
                outside[source] += value
            with self.subTest(profile=profile.id):
                for name in set(inside) & set(outside):
                    self.assertEqual(inside[name], outside[name], name)

    def test_summary(self):
        data = summary(find_profile("family"), TODAY)
        self.assertEqual(data["tabs"], list(TABS))
        self.assertEqual(data["allocation"][0]["asset"], "real estate")
        self.assertAlmostEqual(data["net"], data["assets"] + data["liabilities"])
        self.assertLess(data["liabilities"], 0)
        self.assertAlmostEqual(sum(item["amount"] for item in data["allocation"]), data["assets"])

    def test_find_profile(self):
        self.assertEqual(find_profile(" Young ").id, "young")
        self.assertIsNone(find_profile("nobody"))


class ServiceTests(TestCase):
    def test_tables_are_written_once_per_month(self):
        profile = find_profile("young")
        with NO_RATES:
            owner = demo_owner(profile, TODAY)
            self.assertTrue(is_demo_user(owner))
            self.assertFalse(owner.has_usable_password())
            tables = SheetTable.objects.filter(user=owner)
            self.assertEqual(sorted(tables.values_list("name", flat=True)), sorted(TABS))
            self.assertEqual(set(tables.values_list("source", flat=True)), {source_of(profile, TODAY)})
            first = tables.get(name="history").synced_at

            self.assertEqual(demo_owner(profile, TODAY + datetime.timedelta(days=3)), owner)
            self.assertEqual(tables.get(name="history").synced_at, first)  # même mois : rien n'est réécrit

            demo_owner(profile, datetime.date(2027, 1, 2))
            history = tables.get(name="history")
            self.assertEqual(history.source, source_of(profile, datetime.date(2027, 1, 2)))
            self.assertEqual(history.rows.last().data["Date"], "2027-01-01")

    def test_profiles_have_separate_owners(self):
        with NO_RATES:
            young = demo_owner(find_profile("young"), TODAY)
            retire = demo_owner(find_profile("retire"), TODAY)
        self.assertNotEqual(young, retire)
        self.assertFalse(SheetTable.objects.filter(user__isnull=True).exists())  # les données du site ne bougent pas


@override_settings(ACCESS_EVERYONE_FOR_TESTS=False)
class ApiTests(TestCase):
    """Ouverte à tous, même sans compte ; ne touche jamais aux tables du compte."""

    def setUp(self):
        self.member = account()  # membre : ni abonnement, ni accès gratuit
        self.client.force_login(self.member)

    def test_profiles(self):
        response = self.client.get("/api/demo/")
        self.assertEqual(response.status_code, 200, response.content)
        profiles = response.json()["profiles"]
        self.assertEqual([item["id"] for item in profiles], [profile.id for profile in PROFILES])
        self.assertTrue(all(item["net"] > 0 for item in profiles))

    def test_table_for_a_member(self):
        with NO_RATES:
            response = self.client.get("/api/demo/picker/data/portfolio/")
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual(body["name"], "portfolio")
        self.assertIn("Sector", body["columns"])
        self.assertEqual(body["types"][ASSETS], "amount")
        self.assertFalse(SheetTable.objects.filter(user=self.member).exists())
        # La vraie table du membre reste réservée à l'accès complet
        self.assertEqual(self.client.get("/api/data/portfolio/").status_code, 402)

    def test_history_with_projection(self):
        with NO_RATES:
            response = self.client.get("/api/demo/fire/data/history/?projection=1")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertIsNotNone(response.json()["projection"])

    def test_unknown_profile_and_tab(self):
        self.assertEqual(self.client.get("/api/demo/nobody/data/portfolio/").json()["code"], "demo_not_found")
        with NO_RATES:
            response = self.client.get("/api/demo/young/data/stock/")
        self.assertEqual((response.status_code, response.json()["code"]), (404, "table_not_found"))

    def test_signed_out(self):
        self.client.logout()
        self.assertEqual(self.client.get("/api/demo/").status_code, 200)
        profiles = Profile.objects.count()
        with NO_RATES:
            response = self.client.get("/api/demo/young/data/portfolio/?currency=EUR")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertTrue(response.json()["rows"])
        self.assertEqual(Profile.objects.count(), profiles)  # un visiteur ne crée pas de profil
        # Les vraies données restent fermées
        self.assertEqual(self.client.get("/api/data/portfolio/").status_code, 401)
        self.assertEqual(self.client.get("/api/data/portfolio/?values=raw").status_code, 401)

    def test_visitors_have_their_own_limit(self):
        cache.clear()
        self.client.logout()
        with mock.patch.object(SimpleRateThrottle, "THROTTLE_RATES", {"open": "2/min", "anon": "1/min", "user": "9/min"}):
            self.assertEqual([self.client.get("/api/demo/").status_code for _ in range(3)], [200, 200, 429])
        cache.clear()

    def test_demo_owners_cannot_sign_in(self):
        with NO_RATES:
            self.client.get("/api/demo/young/data/portfolio/")
        owner = get_user_model().objects.get(username="demo-young")
        self.assertFalse(owner.is_active)
        self.assertFalse(hasattr(owner, "google_account"))
