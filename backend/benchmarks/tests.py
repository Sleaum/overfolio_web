import datetime
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings

from core.testing import SignedInTestCase
from fx.models import ExchangeRate

from . import assets, bigmac, yahoo
from .models import BenchmarkPrice

# 2026-12-03 et 2026-12-04 à 8 h, heure de Londres (gmtoffset 0) ; un jour sans cours (None)
CHART = {
    "chart": {
        "result": [
            {
                "meta": {"currency": "USD", "symbol": "CSPX.L", "gmtoffset": 0},
                "timestamp": [1796284800, 1796371200, 1796457600],
                "indicators": {"quote": [{"close": [700.0, 705.0, None]}], "adjclose": [{"adjclose": [700.5, 705.5, None]}]},
            }
        ],
        "error": None,
    }
}


class ParseTests(TestCase):
    def test_adjusted_close_by_local_day(self):
        currency, rows = yahoo.parse_chart(CHART)
        self.assertEqual(currency, "USD")
        self.assertEqual(rows, [(datetime.date(2026, 12, 3), 700.5), (datetime.date(2026, 12, 4), 705.5)])

    def test_pence_become_pounds(self):
        payload = {"chart": {"result": [{**CHART["chart"]["result"][0], "meta": {"currency": "GBp", "gmtoffset": 0}}]}}
        currency, rows = yahoo.parse_chart(payload)
        self.assertEqual(currency, "GBP")
        self.assertAlmostEqual(rows[0][1], 7.005)

    def test_cents_become_dollars(self):  # maïs, blé… à Chicago
        payload = {"chart": {"result": [{**CHART["chart"]["result"][0], "meta": {"currency": "USX", "gmtoffset": 0}}]}}
        currency, rows = yahoo.parse_chart(payload)
        self.assertEqual(currency, "USD")
        self.assertAlmostEqual(rows[0][1], 7.005)

    def test_unexpected_answer_raises(self):
        with self.assertRaises(Exception):
            yahoo.parse_chart({"chart": {"result": None, "error": {"code": "Not Found"}}})


class FetchTests(TestCase):
    def test_full_history_is_asked_with_dates(self):  # range=max : un cours par mois seulement
        with mock.patch.object(yahoo.requests, "get") as get:
            yahoo._fetch("GC=F", True)
            yahoo._fetch("GC=F", False)
        full, recent = [call.kwargs["params"] for call in get.call_args_list]
        self.assertEqual((full["interval"], full["period1"], "range" in full), ("1d", 0, False))
        self.assertGreater(full["period2"], 0)
        self.assertEqual((recent["range"], "period1" in recent), ("3mo", False))


@override_settings(BENCHMARKS_FETCH=True)
class UpdateTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_full_history_then_never_raises(self):
        with mock.patch.object(yahoo, "_fetch", return_value=CHART) as fetch:
            update = yahoo.update_benchmarks(["sp500"], today=datetime.date(2026, 12, 5))
        fetch.assert_called_once_with("CSPX.L", True)
        self.assertEqual(update.added, {"CSPX.L": 2})
        self.assertEqual(update.error, "")
        with mock.patch.object(yahoo, "_fetch", side_effect=OSError("réseau")):
            update = yahoo.update_benchmarks(["sp500"], force=True, today=datetime.date(2026, 12, 8))
        self.assertEqual(update.error, "benchmarks_unreachable")
        self.assertEqual(BenchmarkPrice.objects.count(), 2)  # les cours en base restent

    def test_checked_once_per_hour(self):
        with mock.patch.object(yahoo, "_fetch", return_value=CHART) as fetch:
            yahoo.update_benchmarks(["sp500"], today=datetime.date(2026, 12, 8))
            yahoo.update_benchmarks(["sp500"], today=datetime.date(2026, 12, 8))
        self.assertEqual(fetch.call_count, 1)

    @override_settings(BENCHMARKS_FETCH=False)
    def test_switched_off(self):
        with mock.patch.object(yahoo, "_fetch") as fetch:
            yahoo.update_benchmarks(["sp500"])
        fetch.assert_not_called()


class ViewTests(SignedInTestCase):
    def setUp(self):
        super().setUp()
        day = datetime.date(2026, 12, 3)
        BenchmarkPrice.objects.create(symbol="CSPX.L", date=day, close=116.0, currency="USD")
        BenchmarkPrice.objects.create(symbol="C40.PA", date=day, close=50.0, currency="EUR")
        ExchangeRate.objects.create(date=day, currency="USD", rate="1.16")

    def test_converted_into_display_currency(self):
        body = self.client.get("/api/benchmarks/?ids=sp500,cac40&currency=EUR&from=2026-12-01").json()
        series = {item["id"]: item for item in body["series"]}
        self.assertEqual(series["sp500"]["points"], [["2026-12-03", 100.0]])
        self.assertEqual(series["cac40"]["points"], [["2026-12-03", 50.0]])
        self.assertEqual(len(body["available"]), 5)

    def test_usd(self):
        body = self.client.get("/api/benchmarks/?ids=cac40&currency=USD").json()
        self.assertEqual(body["series"][0]["points"], [["2026-12-03", 58.0]])

    def test_unknown_benchmark(self):
        response = self.client.get("/api/benchmarks/?ids=dax")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["code"], "invalid_benchmark")


# Prix inventés ; colonnes utiles du fichier de The Economist
BIG_MAC = """date,iso_a3,currency_code,name,local_price,dollar_ex
2026-01-01,EUZ,EUR,Euro area,5,0.8
2026-07-01,EUZ,EUR,Euro area,6,0.9
2026-07-01,FRA,EUR,France,9,0.9
2026-07-01,USA,USD,United States,7,1
2026-07-01,ARG,ARS,Argentina,7000,1000
2026-07-01,CHE,CHF,Switzerland,,0.8
"""


class BigMacParseTests(TestCase):
    def test_one_price_per_currency_and_edition(self):
        prices = bigmac.parse_big_mac(BIG_MAC)
        self.assertEqual(prices["EUR"], {datetime.date(2026, 1, 1): 5.0, datetime.date(2026, 7, 1): 6.0})  # zone euro, pas la France
        self.assertEqual(set(prices), {"EUR", "USD"})  # devise hors BCE et prix vide écartés

    def test_unexpected_file_raises(self):
        with self.assertRaises(Exception):
            bigmac.parse_big_mac("404: Not Found")


@override_settings(BENCHMARKS_FETCH=True)
class AssetUpdateTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_big_mac_read_again_only_for_a_new_edition(self):
        with mock.patch.object(bigmac, "_fetch", return_value=BIG_MAC) as fetch:
            update = assets.update_assets(["bigmac"], today=datetime.date(2026, 7, 20))
            self.assertEqual(update.added, {"BIGMAC-": 3})
            cache.clear()
            assets.update_assets(["bigmac"], today=datetime.date(2026, 12, 1))  # édition de juillet encore la dernière
            self.assertEqual(fetch.call_count, 1)
            assets.update_assets(["bigmac"], today=datetime.date(2027, 1, 20))
            assets.update_assets(["bigmac"], today=datetime.date(2027, 1, 20))  # une fois par jour au plus
            self.assertEqual(fetch.call_count, 2)
        self.assertEqual(BenchmarkPrice.objects.filter(symbol__startswith="BIGMAC-").count(), 3)  # remplacés, pas ajoutés

    def test_source_down_keeps_known_prices(self):
        BenchmarkPrice.objects.create(symbol="BIGMAC-EUR", date=datetime.date(2026, 1, 1), close=5, currency="EUR")
        with mock.patch.object(bigmac, "_fetch", side_effect=OSError("réseau")):
            update = assets.update_assets(["bigmac"], today=datetime.date(2026, 12, 1))
        self.assertEqual(update.error, "benchmarks_unreachable")
        self.assertEqual(BenchmarkPrice.objects.count(), 1)

    def test_markets_come_from_yahoo(self):
        with mock.patch.object(yahoo, "_fetch", return_value=CHART) as fetch:
            assets.update_assets(["gold", "corn"], today=datetime.date(2026, 12, 5))
        self.assertEqual([call.args[0] for call in fetch.call_args_list], ["GC=F", "ZC=F"])


class AssetViewTests(SignedInTestCase):
    url = "/api/benchmarks/assets/"

    def setUp(self):
        super().setUp()
        day = datetime.date(2026, 12, 3)
        ExchangeRate.objects.create(date=day, currency="USD", rate="1.25")
        ExchangeRate.objects.create(date=day, currency="THB", rate="40")
        BenchmarkPrice.objects.create(symbol="GC=F", date=day, close=2500, currency="USD")
        BenchmarkPrice.objects.create(symbol="ZC=F", date=day, close=5, currency="USD")
        for code, price in (("EUR", 6), ("USD", 7)):
            BenchmarkPrice.objects.create(symbol=f"BIGMAC-{code}", date=datetime.date(2026, 7, 1), close=price, currency=code)

    def points(self, query):
        body = self.client.get(f"{self.url}?{query}").json()
        return {item["id"]: item["points"] for item in body["series"]}

    def test_price_of_one_unit_in_the_display_currency(self):
        points = self.points("ids=gold,corn,bitcoin&currency=EUR&from=2026-12-05")
        self.assertEqual(points["gold"], [["2026-12-03", 2000.0]])  # cours du premier relevé : quelques jours avant
        self.assertAlmostEqual(points["corn"][0][1], 5 / 1.25 * 39.36825, places=4)  # le boisseau devient la tonne
        self.assertEqual(points["bitcoin"], [])  # aucun cours en base

    def test_big_mac_of_the_country_of_the_currency(self):
        self.assertEqual(self.points("ids=bigmac&currency=USD&from=2026-12-01")["bigmac"], [["2026-07-01", 7.0]])
        # Pas de prix en bahts en base : celui de la zone euro, converti au taux du jour de l'édition
        ExchangeRate.objects.create(date=datetime.date(2026, 7, 1), currency="THB", rate="38")
        self.assertEqual(self.points("ids=bigmac&currency=THB&from=2026-12-01")["bigmac"], [["2026-07-01", 228.0]])

    def test_refusals(self):
        for query, code in (("ids=wheat", "invalid_asset"), ("ids=gold&currency=ZZZ", "invalid_asset_currency"), ("ids=gold&from=hier", "invalid_asset_date")):
            response = self.client.get(f"{self.url}?{query}")
            self.assertEqual((response.status_code, response.json()["code"]), (400, code))

    @override_settings(BENCHMARKS_FETCH=True)
    def test_error_code_of_the_assets(self):
        cache.clear()
        with mock.patch.object(yahoo, "_fetch", side_effect=OSError("réseau")):
            body = self.client.get(f"{self.url}?ids=gold").json()
        self.assertEqual(body["error"], "assets_unreachable")
        self.assertEqual(len(body["series"][0]["points"]), 1)
