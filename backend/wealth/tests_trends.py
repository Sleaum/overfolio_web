import datetime
import math
from unittest import mock

import requests
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings

from benchmarks.models import PriceTrend
from benchmarks.yahoo import parse_closes, paused
from googlesheet.models import SheetTable

from .trends import WINDOW_DAYS, price_trends, refresh_trends, regression, start_trends, trend_of

TODAY = datetime.date(2026, 12, 18)  # un vendredi


def days(count, last=TODAY, weekend=True):
    """Les jours jusqu'à `last` sur `count` jours ; sans samedi ni dimanche si `weekend` est faux."""
    found = [last - datetime.timedelta(days=i) for i in range(count)][::-1]
    return [day for day in found if weekend or day.weekday() < 5]


def http_error(status):
    response = requests.Response()
    response.status_code = status
    return requests.HTTPError(response=response)


class TrendTests(TestCase):
    def test_same_period_for_stocks_and_crypto(self):
        start = TODAY - datetime.timedelta(days=WINDOW_DAYS)
        # Cours de 1000 avant la période, 100 pendant : la moyenne n'en garde rien, tous les jours ou jours de bourse
        for weekend in (True, False):
            closes = [(day, 100.0 if day > start else 1000.0) for day in days(365, weekend=weekend)]
            closes[-1] = (closes[-1][0], 120.0)
            found = trend_of(closes, TODAY)
            count = sum(1 for day, _ in closes if day > start)
            self.assertAlmostEqual(found["average"], 100 + 20 / count)
            self.assertEqual((found["price"], found["last_date"]), (120.0, TODAY))
        self.assertAlmostEqual(count, 200, delta=10)  # 290 jours : 200 séances, jours fériés mis à part

    def test_regression_line_and_standard_deviation(self):
        # Une croissance régulière, avec un écart de +2 % et −2 % en alternance : la droite suit la croissance, σ vaut 2 %
        closes = [(day, 100 * math.exp(0.0002 * i + (0.02 if i % 2 else -0.02))) for i, day in enumerate(days(7000))]
        line, sigma = regression(closes)
        self.assertAlmostEqual(line, 100 * math.exp(0.0002 * 6999), delta=0.5)
        self.assertAlmostEqual(sigma, 0.02, places=4)
        self.assertEqual(regression([(day, 5.0) for day in days(280)]), (None, None))  # cours immobile
        # Au-dessus de sa moyenne, mais sous sa droite : les deux lectures ne disent pas la même chose
        rising = [(day, 100.0 + i + (i % 3)) for i, day in enumerate(days(365))]
        rising[-1] = (TODAY, 440.0)
        found = trend_of(rising, TODAY)
        self.assertGreater(found["price"], found["average"])
        self.assertLess(found["price"], found["line"])

    def test_twenty_years_or_since_the_listing(self):
        prices = lambda count: [(day, 100.0 + i % 7) for i, day in enumerate(days(count, weekend=False))]
        self.assertEqual(trend_of(prices(7319), TODAY)["years"], 20)
        self.assertEqual(trend_of(prices(7302), TODAY)["years"], 20)  # à quelques jours près
        self.assertAlmostEqual(trend_of(prices(4383), TODAY)["years"], 12, delta=0.02)
        self.assertIsNone(trend_of([(day, 5.0) for day in days(365)], TODAY)["years"])
        # Les cours d'il y a plus de 20 ans ne comptent pas
        old = [(day - datetime.timedelta(days=7400), 1.0) for day in days(50)]
        self.assertAlmostEqual(trend_of(old + prices(7304), TODAY)["line"], trend_of(prices(7304), TODAY)["line"])

    def test_recent_or_dead_listing_has_no_average(self):
        self.assertIsNone(trend_of([], TODAY))
        recent = trend_of([(day, 1.0) for day in days(200)], TODAY)
        self.assertEqual((recent["price"], recent["average"], recent["line"], recent["years"]), (1.0, None, None, None))
        self.assertIsNone(trend_of([(day, 1.0) for day in days(365, last=TODAY - datetime.timedelta(days=30))], TODAY))

    def test_closes_without_dividends(self):
        stamps = [int(datetime.datetime(2026, 12, day, 9, tzinfo=datetime.timezone.utc).timestamp()) for day in (16, 17, 18)]
        payload = {"chart": {"result": [{
            "meta": {"currency": "GBp", "gmtoffset": 0},
            "timestamp": stamps,
            "indicators": {"quote": [{"close": [1000, None, 1100]}], "adjclose": [{"adjclose": [900, 950, 1100]}]},
        }]}}
        self.assertEqual(
            parse_closes(payload), ("GBP", [(datetime.date(2026, 12, 16), 10.0), (datetime.date(2026, 12, 18), 11.0)])
        )


@override_settings(BENCHMARKS_FETCH=True)
class RefreshTests(TestCase):
    COLUMNS = ["Instrument", "Envelope", "Broker", "Ticker", "Yahoo", "Currency Price", "Quantity", "Assets Master Currency"]

    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create(username="bob")
        portfolio = SheetTable.objects.create(user=self.user, name="portfolio", columns=self.COLUMNS)
        self.history = SheetTable.objects.create(user=self.user, name="history", columns=self.COLUMNS)
        rows = [
            ["MSCI World", "PEA", "", "EPA:CW8", "", "EUR", 1, 500],
            ["MSCI World", "CTO", "", "EPA:CW8", "", "EUR", 1, 300],
            ["LVMH", "CTO", "", "MC", "", "EUR", 1, 700],  # « MC » seul : coté en dollars, un autre titre
            ["Compte", "", "", "EUR", "", "", 1, 100],
        ]
        for position, row in enumerate(rows):
            portfolio.rows.create(position=position, data=dict(zip(self.COLUMNS, row)))

    @staticmethod
    def closes(symbol, _days):
        return ("EUR" if symbol == "CW8.PA" else "USD"), [(day, 100.0) for day in days(364)] + [(TODAY + datetime.timedelta(days=1), 110.0)]

    def test_each_symbol_once_then_by_line(self):
        with mock.patch("wealth.trends.fetch_closes", side_effect=self.closes) as fetch:
            self.assertEqual(refresh_trends(self.user, TODAY), 2)
            self.assertEqual(refresh_trends(self.user, TODAY), 0)
        self.assertEqual([call.args[0] for call in fetch.call_args_list], ["CW8.PA", "MC"])  # ni EUR, ni deux fois CW8
        found = price_trends(self.history)
        self.assertEqual(set(found), {"msci world|pea||cw8", "msci world|cto||cw8"})
        line = found["msci world|pea||cw8"]
        self.assertAlmostEqual(line["pct"], 9.96, delta=0.02)
        self.assertAlmostEqual(line["sigmas"], math.log(line["price"] / line["line"]) / line["sigma"], places=3)
        self.assertGreater(line["sigmas"], 3)
        self.assertEqual((line["symbol"], line["currency"], line["date"]), ("CW8.PA", "EUR", "2026-12-19"))
        self.assertIsNone(price_trends(SheetTable.objects.get(name="portfolio")))

    def test_recent_listing_is_sent_without_average(self):
        recent = lambda symbol, _days: ("EUR", [(day, 100.0) for day in days(60)])
        with mock.patch("wealth.trends.fetch_closes", side_effect=recent):
            refresh_trends(self.user, TODAY)
        line = price_trends(self.history)["msci world|pea||cw8"]
        self.assertEqual((line["price"], line["pct"], line["sigmas"]), (100.0, None, None))
        self.assertIn("trop récent", str(PriceTrend.objects.get(symbol="CW8.PA")))

    def test_network_error_keeps_the_average_and_retries(self):
        PriceTrend.objects.create(symbol="CW8.PA", currency="EUR", price=90, average=100, last_date=TODAY)
        with mock.patch("wealth.trends.fetch_closes", side_effect=OSError) as fetch:
            refresh_trends(self.user, TODAY)
            refresh_trends(self.user, TODAY)
        self.assertEqual(fetch.call_count, 4)
        self.assertAlmostEqual(price_trends(self.history)["msci world|pea||cw8"]["pct"], -10)
        self.assertIsNone(price_trends(self.history)["msci world|pea||cw8"]["sigmas"])  # lue avant la droite
        PriceTrend.objects.update(line=95, sigma=3)  # droite d'avant, sur 290 jours : ignorée
        self.assertIsNone(price_trends(self.history)["msci world|pea||cw8"]["sigmas"])

    def test_unknown_symbol_is_not_asked_again(self):
        with mock.patch("wealth.trends.fetch_closes", side_effect=http_error(404)) as fetch:
            refresh_trends(self.user, TODAY)
            refresh_trends(self.user, TODAY)
        self.assertEqual(fetch.call_count, 2)
        self.assertFalse(paused())

    def test_too_many_requests_stops_everything(self):
        with mock.patch("wealth.trends.fetch_closes", side_effect=http_error(429)) as fetch:
            refresh_trends(self.user, TODAY)
            refresh_trends(self.user, TODAY)
        self.assertEqual(fetch.call_count, 1)
        self.assertTrue(paused())

    @override_settings(BENCHMARKS_FETCH=False)
    def test_switched_off(self):
        with mock.patch("wealth.trends.fetch_closes") as fetch:
            self.assertEqual(refresh_trends(self.user), 0)
            self.assertIsNone(start_trends(self.user))
        fetch.assert_not_called()

    def test_in_background(self):
        with mock.patch("wealth.trends.threading.Thread") as thread:
            self.assertIsNone(start_trends(self.user))
        thread.return_value.start.assert_called_once()
