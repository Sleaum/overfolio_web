import datetime
from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase

from core.testing import SignedInTestCase
from django.utils import timezone

from fx.ecb import Update
from fx.models import ExchangeRate

from googlesheet.models import SheetTable

from .daily import portfolio_totals, price_days, record_portfolio_day
from .models import PortfolioDay
from .tests_currencies import SHEET_CONFIG, read_tab

NOV_20 = datetime.date(2026, 11, 20)


class PortfolioDayTests(SignedInTestCase):
    """Total de portfolio gardé chaque jour : variation « 24h » de Snapshot (daily.py)."""
    sheet = SHEET_CONFIG


    def setUp(self):
        super().setUp()
        cache.clear()
        for code, rate in (("USD", "1.16"), ("THB", "37.5")):
            ExchangeRate.objects.create(date=NOV_20, currency=code, rate=Decimal(rate))

    def sync(self):
        cache.clear()  # pas de délai entre deux synchronisations du test
        with mock.patch("googlesheet.sync.open_spreadsheet", return_value=object()), \
                mock.patch("googlesheet.sync.read_worksheet_values", side_effect=read_tab), \
                mock.patch("wealth.currencies.update_rates", return_value=Update(latest=NOV_20)):
            response = self.client.post("/api/data/sync/")
        self.assertEqual(response.status_code, 200, response.content)
        # Synchronisation du 21 novembre (la date du jour ne doit pas dépendre du jour où le test tourne)
        SheetTable.objects.filter(name="portfolio").update(
            synced_at=datetime.datetime(2026, 11, 21, 10, tzinfo=datetime.timezone.utc)
        )

    def previous(self, currency=""):
        query = f"?currency={currency}" if currency else ""
        return self.client.get(f"/api/data/portfolio/{query}").json()["previous_day"]

    def test_sync_keeps_todays_total(self):
        self.sync()
        record = PortfolioDay.objects.get(user=self.user, day=timezone.localdate())
        self.assertEqual((record.assets, record.liabilities, record.currency, record.source), (37500, 0, "THB", "id-site"))
        self.sync()  # deuxième synchronisation du jour : le relevé est remplacé, pas doublé
        self.assertEqual(PortfolioDay.objects.filter(user=self.user).count(), 1)

    def test_negative_asset_is_a_debt(self):
        """Découvert écrit dans la colonne des actifs : compté en dette, comme sur le site (lib/amounts.js)."""
        columns = ["Asset", "Assets Master Currency", "Liabilities Master Currency"]
        table = SheetTable.objects.create(user=self.user, name="portfolio", columns=columns)
        for position, values in enumerate([["stock", 1000, ""], ["fiat", -200, ""], ["real estate", "", -300]]):
            table.rows.create(position=position, data=dict(zip(columns, values)))
        self.assertEqual(portfolio_totals(table), (1000, -500))

    def test_previous_day_in_display_currency(self):
        self.sync()
        PortfolioDay.objects.all().delete()
        self.assertIsNone(self.previous())  # premier jour : rien à comparer
        PortfolioDay.objects.create(
            user=self.user, day=NOV_20, assets=30000, liabilities=-3750, currency="THB", source="id-site", prices={"or|cto|": 3750}
        )
        PortfolioDay.objects.create(user=self.user, day=NOV_20 - datetime.timedelta(days=1), assets=1, currency="THB", source="id-site")
        self.assertEqual(self.previous(), {"date": "2026-11-20", "assets": 800, "liabilities": -100, "prices": {"or|cto|": 100}})
        self.assertEqual(
            self.previous("THB"), {"date": "2026-11-20", "assets": 30000, "liabilities": -3750, "prices": {"or|cto|": 3750}}
        )
        self.assertEqual(self.previous("USD")["assets"], 928)

    def test_same_day_other_document_and_other_owner_are_ignored(self):
        self.sync()
        PortfolioDay.objects.all().delete()
        PortfolioDay.objects.create(user=self.user, day=datetime.date(2026, 11, 21), assets=5, currency="THB", source="id-site")  # même jour
        PortfolioDay.objects.create(user=self.user, day=NOV_20, assets=5, currency="THB", source="autre-feuille")
        alice = get_user_model().objects.create(username="alice")
        PortfolioDay.objects.create(user=alice, day=NOV_20, assets=5, currency="THB", source="id-site")
        self.assertIsNone(self.previous())

    def test_missing_rate_gives_no_change(self):
        self.sync()
        PortfolioDay.objects.create(user=self.user, day=NOV_20 - datetime.timedelta(days=30), assets=30000, currency="THB", source="id-site")
        self.assertIsNone(self.previous())  # pas de taux THB ce jour-là : pas de variation fausse
        self.assertEqual(self.previous("THB")["assets"], 30000)  # dans la devise de la feuille, aucun taux nécessaire

    def test_no_portfolio_table(self):
        self.assertIsNone(record_portfolio_day(self.user))
        history = SheetTable.objects.create(user=self.user, name="history", columns=["Date"])
        self.assertIsNone(self.client.get(f"/api/data/{history.name}/").json()["previous_day"])


class PriceDayTests(TestCase):
    """Prix de chaque ligne gardés chaque jour (daily.py) : vraies variations sur quelques jours dans Snapshot."""

    COLUMNS = ["Date", "Asset", "Instrument", "Envelope", "Broker", "Quantity", "Assets Master Currency"]

    def setUp(self):
        self.user = get_user_model().objects.create(username="bob")
        self.portfolio = SheetTable.objects.create(user=self.user, name="portfolio", columns=self.COLUMNS, source="doc", currency="EUR")
        self.history = SheetTable.objects.create(user=self.user, name="history", columns=self.COLUMNS, source="doc")
        rows = [
            ["2026-11-20", "stock", "Apple", "CTO", "Boursorama", 10, 2000],
            ["2026-11-20", "stock", " Apple ", "cto", "boursorama", 5, 1000],  # même ligne écrite autrement : additionnée
            ["2026-11-19", "gold", "Or", "", "", 2, 300],
            ["2026-11-20", "fiat", "Livret", "", "", 0, 500],  # sans quantité : pas de prix
        ]
        for position, row in enumerate(rows):
            self.portfolio.rows.create(position=position, data=dict(zip(self.COLUMNS, row)))
        ExchangeRate.objects.create(date=NOV_20, currency="USD", rate=Decimal("1.16"))

    def test_sync_keeps_each_line_price_at_the_positions_date(self):
        record = record_portfolio_day(self.user, day=datetime.date(2026, 11, 21))
        self.assertEqual(record.positions_date, NOV_20)
        self.assertEqual(record.prices, {"apple|cto|boursorama": 200, "or||": 150})

    def test_two_securities_with_the_same_name_keep_their_own_price(self):
        """Deux ETF de même nom dans la même enveloppe : le ticker les sépare, avec ou sans place de cotation."""
        self.portfolio.columns = [*self.COLUMNS, "Ticker"]
        self.portfolio.save()
        self.portfolio.rows.all().delete()
        for position, (ticker, quantity, amount) in enumerate([("EPA:AAA", 10, 1000), ("BBB", 100, 1000), ("AAA", 5, 510)]):
            row = ["2026-11-20", "etf", "Monde", "PEA", "", quantity, amount, ticker]
            self.portfolio.rows.create(position=position, data=dict(zip(self.portfolio.columns, row)))
        record = record_portfolio_day(self.user, day=NOV_20)
        self.assertEqual(record.prices, {"monde|pea||aaa": round(1510 / 15, 6), "monde|pea||bbb": 10})

    def test_price_days_in_display_currency(self):
        PortfolioDay.objects.create(user=self.user, day=NOV_20, positions_date=NOV_20, prices={"apple|cto|": 200}, source="doc")
        PortfolioDay.objects.create(
            user=self.user, day=datetime.date(2026, 11, 21), prices={"apple|cto|": 210, "or||": 150}, source="doc"
        )  # sans date des positions : le jour de la synchronisation
        PortfolioDay.objects.create(user=self.user, day=datetime.date(2026, 11, 19), prices={"x||": 1}, source="autre")  # autre document : écarté
        today = datetime.date(2026, 11, 22)
        self.assertEqual(
            price_days(self.history, "EUR", today),
            {
                "keys": ["apple|cto|", "or||"],
                "days": [{"date": "2026-11-20", "prices": [200, None]}, {"date": "2026-11-21", "prices": [210, 150]}],
            },
        )
        usd = price_days(self.history, "USD", today)
        self.assertEqual(usd["days"][0]["prices"], [232, None])  # 200 € à 1,16 $
        self.assertEqual(len(usd["days"]), 2)  # samedi 21 : taux du vendredi 20
        self.assertIsNone(price_days(self.history, "EUR", today + datetime.timedelta(days=100)))  # trop anciens
        self.assertIsNone(price_days(self.portfolio, "EUR", today))  # seulement pour history

    def test_sent_with_history_projection_only(self):
        PortfolioDay.objects.create(user=self.user, day=NOV_20, prices={"apple|cto|": 200}, source="doc")
        self.client.force_login(self.user)
        with self.settings(ACCESS_EVERYONE_FOR_TESTS=True), mock.patch("wealth.daily.timezone.localdate", return_value=NOV_20):
            body = self.client.get("/api/data/history/?projection=1").json()
            self.assertEqual(body["price_days"]["keys"], ["apple|cto|"])
            self.assertIsNone(self.client.get("/api/data/history/").json()["price_days"])
