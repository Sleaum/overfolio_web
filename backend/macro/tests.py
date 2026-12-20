import datetime
from unittest import mock

from django.test import TestCase, override_settings
from django.utils import timezone

from core.testing import SignedInTestCase

from benchmarks.models import BenchmarkPrice

from .markets import MARKETS, market_series, update_markets, weekly
from .models import MacroFetch, MacroPoint
from .sources import JOBS, SERIES, parse_imf, parse_period, parse_sdmx_csv, parse_world_bank
from .update import update_macro

# Extrait d'une vraie réponse de l'OCDE (DF_FINMARK), lignes dans le désordre comme la source les donne
OECD_CSV = (
    "DATAFLOW,REF_AREA,FREQ,MEASURE,UNIT_MEASURE,ACTIVITY,ADJUSTMENT,TRANSFORMATION,TIME_HORIZ,METHODOLOGY,"
    "TIME_PERIOD,OBS_VALUE,OBS_STATUS,UNIT_MULT,DECIMALS,BASE_PER\r\n"
    "OECD.SDD.STES:DSD_STES@DF_FINMARK(4.0),FRA,M,IRLT,PA,_Z,_Z,_Z,_Z,N,2026-10,4.9016,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_FINMARK(4.0),USA,M,IRLT,PA,_Z,_Z,_Z,_Z,N,2026-10,5.13,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_FINMARK(4.0),USA,M,IRLT,PA,_Z,_Z,_Z,_Z,N,2026-09,4.99,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_FINMARK(4.0),EA20,M,IR3TIB,PA,_Z,_Z,_Z,_Z,N,2026-10,2.634682,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_FINMARK(4.0),CHN,M,IR3TIB,PA,_Z,_Z,_Z,_Z,N,2026-10,1.5,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_FINMARK(4.0),USA,M,IRSTCI,PA,_Z,_Z,_Z,_Z,N,2026-10,3.88,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_FINMARK(4.0),JPN,M,IRLT,PA,_Z,_Z,_Z,_Z,N,2026-10,1.9,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_FINMARK(4.0),USA,M,SHARE,IX,_Z,_Z,_Z,_Z,N,2026-10,180,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_FINMARK(4.0),FRA,M,IR3TIB,PA,_Z,_Z,_Z,_Z,N,2026-10,NaN,A,0,2,\r\n"
)

# SDMX-CSV de la BRI : colonnes avec leur libellé, valeurs fictives
BIS_CSV = (
    "\ufeffSTRUCTURE,STRUCTURE_ID,ACTION,FREQ:Frequency,REF_AREA:Reference area,TIME_PERIOD:Time period,OBS_VALUE:Value\n"
    "dataflow,BIS:WS_CBPOL(1.0),I,M,US,2026-10,4.25\n"
    "dataflow,BIS:WS_CBPOL(1.0),I,M,XM,2026-10,2\n"
    "dataflow,BIS:WS_CBPOL(1.0),I,M,TH,2026-10,1.5\n"
    "dataflow,BIS:WS_CBPOL(1.0),I,M,GB,2026-10,4\n"
)

# Extrait d'une vraie réponse d'Eurostat (prc_hicp_manr) : la zone est dans la colonne « geo »
EUROSTAT_CSV = (
    "DATAFLOW,LAST UPDATE,freq,unit,coicop,geo,TIME_PERIOD,OBS_VALUE,OBS_FLAG,CONF_STATUS\r\n"
    "ESTAT:PRC_HICP_MANR(1.0),06/02/26 23:00:00,M,RCH_A,CP00,EA,2025-11,2.1,,\r\n"
    "ESTAT:PRC_HICP_MANR(1.0),06/02/26 23:00:00,M,RCH_A,CP00,EA,2025-12,2.0,,\r\n"
    "ESTAT:PRC_HICP_MANR(1.0),06/02/26 23:00:00,M,RCH_A,CP00,FR,2025-12,0.7,,\r\n"
    "ESTAT:PRC_HICP_MANR(1.0),06/02/26 23:00:00,M,RCH_A,TOT_X_NRG_FOOD,FR,2025-12,1.3,,\r\n"
    "ESTAT:PRC_HICP_MANR(1.0),06/02/26 23:00:00,M,RCH_A,CP00,DE,2025-12,2.2,,\r\n"
)

# Forme d'une réponse de la Banque mondiale, valeurs fictives
WORLD_BANK_JSON = [
    {"page": 1, "pages": 1, "per_page": 2000, "total": 4},
    [
        {"indicator": {"id": "FP.CPI.TOTL.ZG", "value": "Inflation"}, "country": {"id": "TH", "value": "Thailand"}, "countryiso3code": "THA", "date": "2025", "value": 0.5},
        {"indicator": {"id": "FP.CPI.TOTL.ZG", "value": "Inflation"}, "country": {"id": "TH", "value": "Thailand"}, "countryiso3code": "THA", "date": "2024", "value": 0.4},
        {"indicator": {"id": "FP.CPI.TOTL.ZG", "value": "Inflation"}, "country": {"id": "1W", "value": "World"}, "countryiso3code": "WLD", "date": "2025", "value": None},
        {"indicator": {"id": "FP.CPI.TOTL.ZG", "value": "Inflation"}, "country": {"id": "JP", "value": "Japan"}, "countryiso3code": "JPN", "date": "2025", "value": 2.7},
    ],
]


# Extrait d'une vraie réponse de l'OCDE (croissance trimestrielle) : la période s'écrit « 2026-Q3 »
OECD_GROWTH_CSV = (
    "DATAFLOW,FREQ,ADJUSTMENT,REF_AREA,SECTOR,COUNTERPART_SECTOR,TRANSACTION,INSTR_ASSET,ACTIVITY,EXPENDITURE,UNIT_MEASURE,"
    "PRICE_BASE,TRANSFORMATION,TABLE_IDENTIFIER,TIME_PERIOD,OBS_VALUE,REF_YEAR_PRICE,BASE_PER,CONF_STATUS,DECIMALS,OBS_STATUS,"
    "UNIT_MULT,CURRENCY\r\n"
    "OECD.SDD.NAD:DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD(1.1),Q,Y,CHN,S1,S1,B1GQ,_Z,_Z,_Z,PC,L,GY,T0102,2026-Q3,4.5,,,F,1,A,0,_Z\r\n"
    "OECD.SDD.NAD:DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD(1.1),Q,Y,FRA,S1,S1,B1GQ,_Z,_Z,_Z,PC,L,GY,T0102,2026-Q3,-0.240793314,,,F,1,A,0,_Z\r\n"
    "OECD.SDD.NAD:DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD(1.1),Q,Y,EA,S1,S1,B1GQ,_Z,_Z,_Z,PC,L,GY,T0102,2026-Q2,1.202495004,,,F,1,A,0,_Z\r\n"
)


# Extrait d'une vraie réponse de l'OCDE (DF_CLI) : l'indicateur avancé de la zone euro est celui de G4E
OECD_CLI_CSV = (
    "DATAFLOW,REF_AREA,FREQ,MEASURE,UNIT_MEASURE,ACTIVITY,ADJUSTMENT,TRANSFORMATION,TIME_HORIZ,METHODOLOGY,TIME_PERIOD,"
    "OBS_VALUE,OBS_STATUS,UNIT_MULT,DECIMALS,BASE_PER\r\n"
    "OECD.SDD.STES:DSD_STES@DF_CLI(4.1),G4E,M,LI,IX,_Z,AA,IX,_Z,H,2026-09,100.7529,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_CLI(4.1),EA20,M,CCICP,IX,_Z,AA,IX,_Z,H,2026-11,97.98713,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_CLI(4.1),EA20,M,BCICP,IX,_Z,AA,IX,_Z,H,2026-09,100.0999,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_CLI(4.1),CHN,M,LI,IX,_Z,AA,IX,_Z,H,2026-09,97.30402,A,0,2,\r\n"
    "OECD.SDD.STES:DSD_STES@DF_CLI(4.1),OECD,M,BCICP,IX,_Z,AA,IX,_Z,H,2026-10,100.3729,A,0,2,\r\n"
)


class ParseTests(TestCase):
    def test_periods(self):
        self.assertEqual(parse_period("2026"), datetime.date(2026, 1, 1))
        self.assertEqual(parse_period("2026-Q3"), datetime.date(2026, 7, 1))
        self.assertEqual(parse_period("2026-10"), datetime.date(2026, 10, 1))
        self.assertEqual(parse_period("2026-M10"), datetime.date(2026, 10, 1))
        self.assertEqual(parse_period("2026-10-15"), datetime.date(2026, 10, 15))
        with self.assertRaises(ValueError):
            parse_period("octobre")

    def test_oecd_rows_go_to_their_series_and_zone(self):
        points = parse_sdmx_csv(OECD_CSV, JOBS["oecd_rates"])
        october = datetime.date(2026, 10, 1)
        self.assertEqual(points[("rate_10y", "US")], {datetime.date(2026, 9, 1): 4.99, october: 5.13})
        self.assertEqual(points[("rate_10y", "FR")], {october: 4.9016})
        self.assertEqual(points[("rate_3m", "EA")], {october: 2.634682})
        self.assertEqual(points[("rate_3m", "CN")], {october: 1.5})
        self.assertEqual(points[("rate_overnight", "US")], {october: 3.88})
        # Japon (zone non suivie), indice boursier (mesure non demandée), NaN : écartés
        self.assertNotIn(("rate_10y", "JP"), points)
        self.assertNotIn(("rate_3m", "FR"), points)
        self.assertEqual(len(points), 5)

    def test_labelled_columns_and_bom(self):
        points = parse_sdmx_csv(BIS_CSV, JOBS["bis_policy"])
        october = datetime.date(2026, 10, 1)
        self.assertEqual(points, {("policy_rate", "US"): {october: 4.25}, ("policy_rate", "EA"): {october: 2.0}, ("policy_rate", "TH"): {october: 1.5}})

    def test_daily_values_keep_the_last_day_of_the_month(self):
        text = "REF_AREA,TIME_PERIOD,OBS_VALUE\nUS,2026-10-31,4.5\nUS,2026-10-02,4.25\nUS,2026-11-03,4.5\n"
        points = parse_sdmx_csv(text, JOBS["bis_policy"])
        self.assertEqual(points[("policy_rate", "US")], {datetime.date(2026, 10, 1): 4.5, datetime.date(2026, 11, 1): 4.5})

    def test_unexpected_header_is_refused(self):
        with self.assertRaises(ValueError):
            parse_sdmx_csv("<html>Service unavailable</html>", JOBS["oecd_rates"])

    def test_eurostat_zone_column(self):
        points = parse_sdmx_csv(EUROSTAT_CSV, JOBS["eurostat_hicp"])
        december = datetime.date(2025, 12, 1)
        self.assertEqual(points[("inflation", "EA")], {datetime.date(2025, 11, 1): 2.1, december: 2.0})
        self.assertEqual(points[("inflation", "FR")], {december: 0.7})
        self.assertEqual(points[("inflation_core", "FR")], {december: 1.3})
        self.assertEqual(len(points), 3)  # Allemagne : zone non suivie

    def test_quarterly_growth(self):
        points = parse_sdmx_csv(OECD_GROWTH_CSV, JOBS["oecd_growth"])
        self.assertEqual(points[("growth", "CN")], {datetime.date(2026, 7, 1): 4.5})
        self.assertAlmostEqual(points[("growth", "FR")][datetime.date(2026, 7, 1)], -0.240793314)
        self.assertEqual(points[("growth", "EA")], {datetime.date(2026, 4, 1): 1.202495004})
        self.assertIn("startPeriod=2000-Q1", JOBS["oecd_growth"]["url"])

    def test_leading_indicators(self):
        points = parse_sdmx_csv(OECD_CLI_CSV, JOBS["oecd_cli"])
        september = datetime.date(2026, 9, 1)
        self.assertEqual(points[("cli", "EA")], {september: 100.7529})
        self.assertEqual(points[("business_confidence", "EA")], {september: 100.0999})
        self.assertEqual(points[("consumer_confidence", "EA")], {datetime.date(2026, 11, 1): 97.98713})
        self.assertEqual(points[("cli", "CN")], {september: 97.30402})
        self.assertEqual(len(points), 4)  # OCDE dans son ensemble : zone non suivie

    def test_world_bank(self):
        points = parse_world_bank(WORLD_BANK_JSON, JOBS["wb_inflation"])
        self.assertEqual(points, {("inflation_annual", "TH"): {datetime.date(2025, 1, 1): 0.5, datetime.date(2024, 1, 1): 0.4}})
        with self.assertRaises(ValueError):
            parse_world_bank([{"message": [{"id": "120", "value": "Invalid value"}]}], JOBS["wb_inflation"])

    def test_imf(self):
        # Forme d'une réponse du FMI (DataMapper), valeurs fictives : tous les pays, prévisions comprises
        payload = {"values": {"GGXWDG_NGDP": {"FRA": {"2024": 110.0, "2031": 120.5}, "EURO": {"2024": 86.0}, "JPN": {"2024": 230.0}, "USA": {"2025": None}}}}
        points = parse_imf(payload, JOBS["imf_debt"])
        self.assertEqual(points, {("public_debt", "FR"): {datetime.date(2024, 1, 1): 110.0, datetime.date(2031, 1, 1): 120.5}, ("public_debt", "EA"): {datetime.date(2024, 1, 1): 86.0}})
        with self.assertRaises(ValueError):
            parse_imf({"values": {}}, JOBS["imf_debt"])

    def test_population_projections_from_1960(self):
        self.assertIn("date=1960:2100", JOBS["wb_population"]["url"])
        self.assertIn("source=40", JOBS["wb_population"]["url"])
        self.assertNotIn("source=", JOBS["wb_gdp_usd"]["url"])

    def test_every_series_has_a_job(self):
        self.assertEqual(SERIES["policy_rate"]["jobs"], ["bis_policy"])
        self.assertEqual(SERIES["rate_10y"], {"jobs": ["oecd_rates"], "freq": "M", "sources": ["oecd"]})
        self.assertEqual(SERIES["inflation_annual"], {"jobs": ["wb_inflation"], "freq": "A", "sources": ["worldbank"]})
        # une série donnée par deux sources : les deux sont relues
        self.assertEqual(SERIES["inflation"], {"jobs": ["oecd_prices", "eurostat_hicp"], "freq": "M", "sources": ["oecd", "eurostat"]})


def answer(job):
    name = next(name for name, item in JOBS.items() if item is job)
    return {"oecd_rates": OECD_CSV, "bis_policy": BIS_CSV, "eurostat_hicp": EUROSTAT_CSV, "wb_inflation": WORLD_BANK_JSON}.get(name, "")


@override_settings(MACRO_FETCH=True)
class UpdateTests(TestCase):
    def test_values_are_saved_then_read_again_only_the_next_day(self):
        now = timezone.now()
        with mock.patch("macro.update._fetch", side_effect=answer) as fetch:
            update = update_macro(["rate_10y", "rate_3m"], now=now)
            self.assertEqual(update.error, "")
            self.assertEqual(fetch.call_count, 1)  # une seule requête pour les deux séries
            update_macro(["rate_10y"], now=now + datetime.timedelta(hours=20))
            self.assertEqual(fetch.call_count, 1)
            update_macro(["rate_10y"], now=now + datetime.timedelta(hours=25))
            self.assertEqual(fetch.call_count, 2)
        self.assertEqual(MacroPoint.objects.get(series="rate_10y", area="US", period="2026-10-01").value, 5.13)
        self.assertIsNotNone(MacroFetch.objects.get(job="oecd_rates").updated_at)

    def test_revised_values_replace_the_old_ones(self):
        MacroPoint.objects.create(series="policy_rate", area="US", period="2026-10-01", value=9)
        MacroPoint.objects.create(series="policy_rate", area="US", period="2026-01-01", value=4.5)
        with mock.patch("macro.update._fetch", side_effect=answer):
            update_macro(["policy_rate"])
        self.assertEqual(MacroPoint.objects.get(series="policy_rate", area="US", period="2026-10-01").value, 4.25)
        self.assertTrue(MacroPoint.objects.filter(series="policy_rate", area="US", period="2026-01-01").exists())

    def test_unreachable_source_keeps_the_values_and_retries_an_hour_later(self):
        MacroPoint.objects.create(series="policy_rate", area="US", period="2026-09-01", value=4.5)
        now = timezone.now()
        with mock.patch("macro.update._fetch", side_effect=OSError("réseau")) as fetch:
            self.assertEqual(update_macro(["policy_rate"], now=now).error, "macro_unreachable")
            # dans l'heure : pas de nouvel essai, mais l'erreur reste signalée
            self.assertEqual(update_macro(["policy_rate"], now=now + datetime.timedelta(minutes=30)).error, "macro_unreachable")
            self.assertEqual(fetch.call_count, 1)
            update_macro(["policy_rate"], now=now + datetime.timedelta(minutes=70))
            self.assertEqual(fetch.call_count, 2)
        self.assertEqual(MacroPoint.objects.filter(series="policy_rate").count(), 1)

    def test_a_series_from_two_sources(self):
        with mock.patch("macro.update._fetch", side_effect=answer) as fetch:
            update = update_macro(["inflation"])
        self.assertEqual(fetch.call_count, 2)
        self.assertEqual(update.errors, {"oecd_prices": "macro_invalid"})  # réponse vide ici
        self.assertEqual(MacroPoint.objects.get(series="inflation", area="FR", period="2025-12-01").value, 0.7)

    def test_unreadable_answer(self):
        with mock.patch("macro.update._fetch", return_value="<html></html>"):
            self.assertEqual(update_macro(["policy_rate"]).error, "macro_invalid")
        self.assertEqual(MacroFetch.objects.get(job="bis_policy").error, "macro_invalid")

    @override_settings(MACRO_FETCH=False)
    def test_switched_off(self):
        with mock.patch("macro.update._fetch") as fetch:
            self.assertEqual(update_macro().error, "")
        fetch.assert_not_called()


class MacroViewTests(SignedInTestCase):
    def test_points_by_zone_in_order(self):
        for period, value in (("2026-10-01", 5.13), ("2026-09-01", 4.99)):
            MacroPoint.objects.create(series="rate_10y", area="US", period=period, value=value)
        MacroPoint.objects.create(series="rate_10y", area="FR", period="2026-10-01", value=4.9)
        body = self.client.get("/api/macro/?series=rate_10y,rate_10y").json()
        self.assertEqual(body["error"], "")
        self.assertEqual(body["series"]["rate_10y"]["freq"], "M")
        self.assertEqual(body["series"]["rate_10y"]["points"]["US"], [["2026-09-01", 4.99], ["2026-10-01", 5.13]])
        self.assertEqual(body["series"]["rate_10y"]["points"]["FR"], [["2026-10-01", 4.9]])
        self.assertEqual(body["sources"]["oecd"]["url"], "https://data-explorer.oecd.org/")

    def test_unknown_or_missing_series(self):
        for address in ("/api/macro/", "/api/macro/?series=rate_10y,cours_du_cafe"):
            response = self.client.get(address)
            self.assertEqual(response.status_code, 400)
            self.assertEqual(response.json()["code"], "invalid_macro_series")

    def test_signed_in_only(self):
        self.client.logout()
        self.assertEqual(self.client.get("/api/macro/?series=rate_10y").status_code, 401)


class MarketsTests(SignedInTestCase):
    def test_weekly_keeps_the_last_close_of_each_week(self):
        rows = [(datetime.date(2026, 12, 14), 1.0), (datetime.date(2026, 12, 18), 2.0), (datetime.date(2026, 12, 21), 3.0)]
        self.assertEqual(weekly(rows), [["2026-12-18", 2.0], ["2026-12-21", 3.0]])

    def test_daily_and_weekly_closes(self):
        today = datetime.date(2026, 12, 20)
        for day, close in ((datetime.date(2001, 3, 2), 1200.0), (datetime.date(2026, 12, 17), 6000.0), (datetime.date(2026, 12, 18), 6050.0)):
            BenchmarkPrice.objects.create(symbol="^GSPC", date=day, close=close, currency="USD")
        sp500 = next(item for item in market_series(today) if item["key"] == "sp500")
        self.assertEqual(sp500["currency"], "USD")
        self.assertEqual(sp500["daily"], [["2026-12-17", 6000.0], ["2026-12-18", 6050.0]])  # 2001 : trop ancien
        self.assertEqual(sp500["weekly"], [["2001-03-02", 1200.0], ["2026-12-18", 6050.0]])
        self.assertEqual(next(item for item in market_series(today) if item["key"] == "gold")["daily"], [])

    @override_settings(MACRO_FETCH=True)
    def test_yahoo_errors_become_macro_codes(self):
        def fail(symbol, update, **kwargs):
            update.errors[symbol] = "benchmarks_unreachable"

        with mock.patch("macro.markets.update_symbol", side_effect=fail) as fetch:
            self.assertEqual(update_markets(), "macro_unreachable")
        self.assertEqual(fetch.call_count, len(MARKETS))

    def test_switched_off_in_tests(self):
        with mock.patch("macro.markets.update_symbol") as fetch:
            body = self.client.get("/api/macro/markets/").json()
        fetch.assert_not_called()
        self.assertEqual(body["error"], "")
        self.assertEqual([item["key"] for item in body["markets"]], list(MARKETS))
