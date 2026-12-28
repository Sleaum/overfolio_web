import datetime
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings

from benchmarks.models import DayQuote
import requests

from benchmarks.yahoo import PAUSE_KEY, fetch_quotes, parse_quote, paused, update_benchmarks
from googlesheet.models import SheetTable

from .day_changes import day_changes, line_symbol, portfolio_symbols, refresh_day_quotes, start_refresh, yahoo_symbol

UTC = datetime.timezone.utc


def chart(currency="EUR", price=101.0, closes=(99.0, 100.0, 101.0), days=(15, 16, 17), offset=3600):
    """Réponse « chart » de Yahoo : clôtures des jours `days` de décembre 2026, dernier cours le dernier jour à 16 h."""
    stamps = [int(datetime.datetime(2026, 12, day, 8, tzinfo=UTC).timestamp()) for day in days]
    market = int(datetime.datetime(2026, 12, days[-1], 15, tzinfo=UTC).timestamp())
    return {"chart": {"result": [{
        "meta": {"currency": currency, "regularMarketPrice": price, "regularMarketTime": market, "gmtoffset": offset},
        "timestamp": stamps,
        "indicators": {"quote": [{"close": list(closes)}]},
    }]}}


class YahooQuoteTests(TestCase):
    def test_change_against_the_previous_session_close(self):
        currency, price, previous, market_time = parse_quote(chart())
        self.assertEqual((currency, price, previous), ("EUR", 101.0, 100.0))  # clôture du 16, pas celle du 17
        self.assertEqual(market_time, datetime.datetime(2026, 12, 17, 15, tzinfo=UTC))

    def test_weekend_keeps_fridays_change(self):
        # samedi : dernier cours = clôture du vendredi 18, comparée au jeudi 17
        payload = chart(price=102.0, closes=(100.0, 101.0, 102.0), days=(16, 17, 18))
        self.assertEqual(parse_quote(payload)[1:3], (102.0, 101.0))

    def test_pence_are_pounds(self):
        self.assertEqual(parse_quote(chart(currency="GBp", price=1000, closes=(900, 950, 1000)))[:3], ("GBP", 10.0, 9.5))

    def test_unexpected_answer_raises(self):
        with self.assertRaises(Exception):
            parse_quote({"chart": {"result": None}})


class SymbolTests(TestCase):
    def test_googlefinance_tickers(self):
        cases = {
            "EPA:CW8": "CW8.PA", "NASDAQ:AAPL": "AAPL", "NYSE:BRK.B": "BRK-B", "LON:IWDA": "IWDA.L", "ETR:SAP": "SAP.DE",
            "CURRENCY:BTCEUR": "BTC-EUR", "CURRENCY:EURUSD": "EURUSD=X", "cw8.pa": "CW8.PA", "BTC-EUR": "BTC-EUR",
            "AS:ABC": "ABC.AS", "DE:ABCD": "ABCD.DE", "KRX:000123": "000123.KS", "EPA: CW8": "CW8.PA", "20 francs": None,
            "XYZ:ABC": None, "": None, None: None,
        }
        for ticker, expected in cases.items():
            self.assertEqual(yahoo_symbol(ticker), expected, ticker)

    def test_symbol_of_a_line(self):
        def symbol(asset="", sub="", ticker="", currency="", yahoo=""):
            return line_symbol({"Asset": asset, "Sub Asset": sub, "Ticker": ticker, "Currency Price": currency, "Yahoo": yahoo})

        self.assertEqual(symbol("crypto", "bitcoin", "BTC", "$"), ("BTC-USD", "USD"))  # « BTC » seul est un ETF
        self.assertEqual(symbol("Crypto", "", "eth", "EUR"), ("ETH-EUR", "EUR"))
        self.assertEqual(symbol("crypto", "", "BTC-EUR"), ("BTC-EUR", ""))
        self.assertEqual(symbol("public equity", "etf", "BTC"), ("BTC", ""))
        self.assertEqual(symbol("public equity", "stock", "TSE:ABC", "CA$"), ("ABC.TO", ""))  # « CA$ » n'est pas un code
        self.assertEqual(symbol("public equity", "stock", "TSE:ABC", "CAD"), ("ABC.TO", "CAD"))
        self.assertEqual(symbol("commodity", "gold", "20 francs", "EUR"), ("GC=F", ""))  # pièces : cours de l'once
        self.assertEqual(symbol("métal", "argent", ""), ("SI=F", ""))
        self.assertEqual(symbol("commodity", "gold", "EPA:GOLD"), ("GOLD.PA", ""))  # un fonds coté garde son cours
        self.assertEqual(symbol("commodity", "gold", "pièce", yahoo="XYZ"), ("XYZ", ""))
        self.assertIsNone(symbol("exotic", "collectible", "une carte"))
        self.assertIsNone(symbol("private equity", "fund", ""))


def spark(symbols, currencies):
    """Réponse « spark » de Yahoo : un résultat « chart » par symbole."""
    return {"spark": {"result": [
        {"symbol": symbol, "response": [chart(currency=currencies.get(symbol, "EUR"))["chart"]["result"][0]]}
        for symbol in symbols if symbol in currencies
    ], "error": None}}


def http_error(status):
    response = requests.Response()
    response.status_code = status
    return requests.HTTPError(response=response)


class SparkTests(TestCase):
    def test_batch_answer_by_symbol(self):
        answer = mock.Mock(json=lambda: spark(["CW8.PA", "GC=F"], {"CW8.PA": "EUR", "GC=F": "USD"}), raise_for_status=lambda: None)
        with mock.patch("benchmarks.yahoo.requests.get", return_value=answer) as get:
            found = fetch_quotes(["CW8.PA", "GC=F", "INCONNU"])
        self.assertEqual(get.call_args.kwargs["params"]["symbols"], "CW8.PA,GC=F,INCONNU")
        self.assertEqual(found["CW8.PA"][:3], ("EUR", 101.0, 100.0))
        self.assertEqual(found["GC=F"][0], "USD")
        self.assertIsNone(found["INCONNU"])  # absent de la réponse


@override_settings(BENCHMARKS_FETCH=True)
class DayChangeTests(TestCase):
    COLUMNS = ["Instrument", "Envelope", "Broker", "Ticker", "Yahoo", "Currency Price", "Quantity", "Assets Master Currency"]

    def setUp(self):
        cache.clear()
        self.user = get_user_model().objects.create(username="bob")
        portfolio = SheetTable.objects.create(user=self.user, name="portfolio", columns=self.COLUMNS)
        self.history = SheetTable.objects.create(user=self.user, name="history", columns=self.COLUMNS)
        rows = [
            ["MSCI World", "PEA", "Bourso", "EPA:CW8", "", "EUR", 1, 500],
            ["Or", "CTO", "", "", "GC=F", "", 1, 300],  # colonne Yahoo
            ["LVMH", "CTO", "", "MC", "", "EUR", 1, 700],  # « MC » seul : Moelis & Co en dollars, écarté
            ["Livret", "", "", "", "", "", 1, 100],  # sans symbole
        ]
        for position, row in enumerate(rows):
            portfolio.rows.create(position=position, data=dict(zip(self.COLUMNS, row)))

    CURRENCIES = {"CW8.PA": "EUR", "GC=F": "USD", "MC": "USD"}

    def fake_fetch(self, symbols):
        found = spark(symbols, self.CURRENCIES)["spark"]["result"]
        return {item["symbol"]: parse_quote({"chart": {"result": item["response"]}}) for item in found}

    def test_symbols_of_each_line(self):
        table = SheetTable.objects.get(name="portfolio")
        self.assertEqual(
            portfolio_symbols(table),
            {"msci world|pea|bourso|cw8": ("CW8.PA", "EUR"), "or|cto|": ("GC=F", ""), "lvmh|cto||mc": ("MC", "EUR")},
        )

    def test_refresh_then_changes_by_line(self):
        with mock.patch("wealth.day_changes.fetch_quotes", side_effect=self.fake_fetch) as fetch:
            self.assertEqual(refresh_day_quotes(self.user), 3)
            self.assertEqual(refresh_day_quotes(self.user), 0)  # relus il y a moins d'un quart d'heure : pas d'appel
            self.assertEqual(fetch.call_count, 1)  # les 3 symboles en une seule requête
        changes = day_changes(self.history)
        self.assertEqual(set(changes), {"msci world|pea|bourso|cw8", "or|cto|"})
        self.assertEqual(changes["msci world|pea|bourso|cw8"]["symbol"], "CW8.PA")
        self.assertAlmostEqual(changes["msci world|pea|bourso|cw8"]["pct"], 1.0)
        self.assertEqual(changes["or|cto|"]["currency"], "USD")

    def test_errors_keep_the_previous_quote(self):
        DayQuote.objects.create(symbol="CW8.PA", currency="EUR", price=110, previous_close=100,
                                market_time=datetime.datetime(2026, 12, 16, tzinfo=UTC))
        with mock.patch("wealth.day_changes.fetch_quotes", side_effect=OSError):
            self.assertEqual(refresh_day_quotes(self.user), 0)
        self.assertAlmostEqual(day_changes(self.history)["msci world|pea|bourso|cw8"]["pct"], 10.0)

    @override_settings(BENCHMARKS_FETCH=False)
    def test_switched_off(self):
        with mock.patch("wealth.day_changes.fetch_quotes") as fetch:
            self.assertEqual(refresh_day_quotes(self.user), 0)
        fetch.assert_not_called()

    def test_only_for_history(self):
        self.assertIsNone(day_changes(SheetTable.objects.get(name="portfolio")))
        self.assertIsNone(day_changes(self.history))  # aucun cours en base

    def test_same_symbol_for_many_accounts_is_read_once(self):
        alice = get_user_model().objects.create(username="alice")
        other = SheetTable.objects.create(user=alice, name="portfolio", columns=self.COLUMNS)
        other.rows.create(position=0, data=dict(zip(self.COLUMNS, ["World", "CTO", "", "EPA:CW8", "", "EUR", 1, 10])))
        with mock.patch("wealth.day_changes.fetch_quotes", side_effect=self.fake_fetch) as fetch:
            refresh_day_quotes(self.user)
            refresh_day_quotes(alice)  # CW8.PA vient d'être lu pour bob
        self.assertEqual(fetch.call_count, 1)

    def test_batches_of_twenty(self):
        table = SheetTable.objects.get(name="portfolio")
        for position in range(45):
            table.rows.create(position=10 + position, data=dict(zip(self.COLUMNS, [f"S{position}", "", "", f"S{position}", "", "", 1, 1])))
        with mock.patch("wealth.day_changes.fetch_quotes", side_effect=lambda symbols: dict.fromkeys(symbols)) as fetch:
            refresh_day_quotes(self.user)
        self.assertEqual([len(call.args[0]) for call in fetch.call_args_list], [20, 20, 8])

    def test_too_many_requests_pauses_every_yahoo_call(self):
        table = SheetTable.objects.get(name="portfolio")
        for position in range(30):
            table.rows.create(position=10 + position, data=dict(zip(self.COLUMNS, [f"S{position}", "", "", f"S{position}", "", "", 1, 1])))
        with mock.patch("wealth.day_changes.fetch_quotes", side_effect=http_error(429)) as fetch:
            self.assertEqual(refresh_day_quotes(self.user), 0)
            self.assertEqual(fetch.call_count, 1)  # le lot suivant n'est pas envoyé
            self.assertTrue(paused())
            self.assertEqual(refresh_day_quotes(self.user), 0)
            self.assertEqual(fetch.call_count, 1)  # pendant la pause : aucun appel
        with mock.patch("benchmarks.yahoo._fetch") as benchmark_fetch:
            self.assertEqual(update_benchmarks(["sp500"]).error, "benchmarks_unreachable")  # les ETF de comparaison aussi
        benchmark_fetch.assert_not_called()

    def test_other_errors_do_not_pause(self):
        with mock.patch("wealth.day_changes.fetch_quotes", side_effect=http_error(500)):
            refresh_day_quotes(self.user)
        self.assertFalse(paused())

    @override_settings(DAY_QUOTES_IN_BACKGROUND=False)
    def test_start_refresh_without_thread(self):
        with mock.patch("wealth.day_changes.fetch_quotes", side_effect=self.fake_fetch):
            self.assertEqual(start_refresh(self.user), 3)

    def test_start_refresh_in_background(self):
        with mock.patch("wealth.day_changes.threading.Thread") as thread:
            self.assertIsNone(start_refresh(self.user))
        thread.return_value.start.assert_called_once()
