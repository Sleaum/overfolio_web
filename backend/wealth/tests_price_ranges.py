"""Plus bas et plus haut cours d'une période (wealth/price_ranges.py, benchmarks/yahoo.py), page Taxes. Données inventées."""
import datetime
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, override_settings
from django.utils import timezone

from benchmarks.models import SymbolDays
from benchmarks.yahoo import parse_ranges
from core.testing import SignedInTestCase
from fx.models import ExchangeRate
from googlesheet.models import SheetRow, SheetTable

URL = "/api/price-ranges/"


def chart(currency="EUR", days=((1, 9.0, 11.0, 10.0),)):
    def stamp(day):
        return int(datetime.datetime(2026, 3, day, 12, tzinfo=datetime.timezone.utc).timestamp())

    quote = {"low": [d[1] for d in days], "high": [d[2] for d in days], "close": [d[3] for d in days]}
    return {"chart": {"result": [{"meta": {"currency": currency, "gmtoffset": 0}, "timestamp": [stamp(d[0]) for d in days], "indicators": {"quote": [quote]}}]}}


class ParseRangesTests(SimpleTestCase):
    def test_low_and_high_of_each_day(self):
        currency, days = parse_ranges(chart(days=((2, 9, 11, 10), (1, 8, 12, 10))))
        self.assertEqual((currency, days), ("EUR", [["2026-03-01", 8.0, 12.0], ["2026-03-02", 9.0, 11.0]]))

    def test_pence_and_missing_values(self):
        currency, days = parse_ranges(chart("GBp", days=((1, None, None, 500), (2, None, None, None))))
        self.assertEqual((currency, days), ("GBP", [["2026-03-01", 5.0, 5.0]]))


class PriceRangesTests(SignedInTestCase):
    def setUp(self):
        super().setUp()
        table = SheetTable.objects.create(
            user=self.user, name="history", columns=["Date", "Asset", "Instrument", "Ticker", "Envelope", "Quantity", "Assets Master Currency", "Currency Price"], row_count=2
        )
        rows = [("Fictive SA", "EPA:FIC", "EUR"), ("Dollar Inc", "NASDAQ:DOL", "USD")]
        for position, (name, ticker, currency) in enumerate(rows):
            SheetRow.objects.create(
                table=table, position=position,
                data={"Date": "2026-03-01", "Asset": "public equity", "Instrument": name, "Ticker": ticker, "Envelope": "CTO", "Quantity": 10, "Assets Master Currency": 100, "Currency Price": currency},
            )

    def keep(self, symbol, currency, days):
        return SymbolDays.objects.create(symbol=symbol, currency=currency, since=datetime.date(2026, 1, 1), days=days, fetched_at=timezone.now())

    def ask(self, *lines):
        return self.client.post(URL, {"lines": [{"key": key, "from": start, "to": end} for key, start, end in lines]}, content_type="application/json")

    def test_range_of_the_period_both_ends_included(self):
        self.keep("FIC.PA", "EUR", [["2026-02-28", 1, 99], ["2026-03-01", 9, 11], ["2026-03-31", 8, 10], ["2026-04-01", 1, 99]])
        body = self.ask(("fictive sa|cto||fic", "2026-03-01", "2026-03-31")).json()
        self.assertEqual(body, {"ranges": [{"low": 8.0, "high": 11.0, "symbol": "FIC.PA"}], "pending": False})

    def test_each_day_is_converted_at_its_own_rate(self):
        for day, rate in ((2, 1.0), (3, 2.0)):
            ExchangeRate.objects.create(currency="USD", date=datetime.date(2026, 3, day), rate=rate)
        self.keep("DOL", "USD", [["2026-03-02", 10, 10], ["2026-03-03", 12, 12]])
        found = self.ask(("dollar inc|cto||dol", "2026-03-01", "2026-03-31")).json()["ranges"][0]
        self.assertEqual((found["low"], found["high"]), (6.0, 10.0))

    def test_unknown_line_other_currency_and_empty_period_are_null(self):
        self.keep("FIC.PA", "USD", [["2026-03-02", 9, 11]])  # pas la devise de la feuille : un autre titre
        self.keep("DOL", "USD", [])
        body = self.ask(
            ("aapl|cto||aapl", "2026-03-01", "2026-03-31"), ("fictive sa|cto||fic", "2026-03-01", "2026-03-31"), ("dollar inc|cto||dol", "2026-03-01", "2026-03-31")
        ).json()
        self.assertEqual(body["ranges"], [None, None, None])

    def test_lines_of_another_account_are_not_read(self):
        other = get_user_model().objects.create_user(username="autre")
        SheetTable.objects.filter(name="history").update(user=other)
        self.keep("FIC.PA", "EUR", [["2026-03-02", 9, 11]])
        self.assertEqual(self.ask(("fictive sa|cto||fic", "2026-03-01", "2026-03-31")).json()["ranges"], [None])

    @override_settings(BENCHMARKS_FETCH=True)
    def test_missing_days_are_fetched_once_then_kept(self):
        with mock.patch("wealth.price_ranges.fetch_ranges", return_value=("EUR", [["2026-03-02", 9, 11]])) as fetch:
            for _ in range(2):
                body = self.ask(("fictive sa|cto||fic", "2026-03-01", "2026-03-31")).json()
        self.assertEqual(body["ranges"][0]["high"], 11)
        self.assertEqual(fetch.call_count, 1)

    @override_settings(BENCHMARKS_FETCH=True)
    def test_unreachable_source_never_fails(self):
        with mock.patch("wealth.price_ranges.fetch_ranges", side_effect=OSError):
            response = self.ask(("fictive sa|cto||fic", "2026-03-01", "2026-03-31"))
        self.assertEqual((response.status_code, response.json()["ranges"]), (200, [None]))

    @override_settings(BENCHMARKS_FETCH=True)
    def test_beyond_the_limit_the_rest_waits(self):
        with mock.patch("wealth.price_ranges.MAX_FETCHES", 1), mock.patch("wealth.price_ranges.fetch_ranges", return_value=("EUR", [["2026-03-02", 9, 11]])):
            body = self.ask(("fictive sa|cto||fic", "2026-03-01", "2026-03-31"), ("dollar inc|cto||dol", "2026-03-01", "2026-03-31")).json()
        self.assertTrue(body["pending"])

    def test_invalid_requests(self):
        for body in ({}, {"lines": "x"}, {"lines": [{"key": "", "from": "2026-03-01", "to": "2026-03-02"}]}, {"lines": [{"key": "a", "from": "2026-03-03", "to": "2026-03-02"}]}, {"lines": [{"key": "a", "from": "hier", "to": "2026-03-02"}]}, {"lines": [{"key": "a", "from": "2026-03-01", "to": "2026-03-02"}] * 401}):
            response = self.client.post(URL, body, content_type="application/json")
            self.assertEqual((response.status_code, response.json()["code"]), (400, "invalid_price_ranges"), str(body)[:80])
