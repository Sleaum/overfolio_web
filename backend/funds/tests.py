"""Composition des ETF indiciels (funds) : lecture du fichier iShares, mise à jour, API."""
import datetime
from unittest import mock

from django.core.management import call_command
from django.test import TestCase, override_settings

from core.testing import SignedInTestCase

from .catalog import FUNDS
from .ishares import Holdings, HoldingsError, parse_holdings, store, update_funds
from .models import Fund

# Fichier tel qu'iShares le donne (raccourci) : en-tête du fonds, colonnes, actions, liquidités, texte légal
SAMPLE = '''﻿iShares MSCI World ETF
Fund Holdings as of,"Dec 10, 2026"
Inception Date,"Jan 10, 2012"
Shares Outstanding,"49,000,000.00"
Stock,"-"
Bond,"-"
Cash,"-"
Other,"-"
 
Ticker,Name,Sector,Asset Class,Market Value,Weight (%),Notional Value,Quantity,Price,Location,Exchange,Currency,FX Rate,Market Currency,Accrual Date
"AAPL","APPLE INC","Information Technology","Equity","1,000.00","6.00","1,000.00","1.00","1.00","United States","NASDAQ","USD","1.00","USD","-"
"MSFT","MICROSOFT CORP","Information Technology","Equity","1,000.00","3.00","1,000.00","1.00","1.00","United States","NASDAQ","USD","1.00","USD","-"
"ASML","ASML HOLDING NV","Information Technology","Equity","1,000.00","0.50","1,000.00","1.00","1.00","Netherlands","Euronext Amsterdam","EUR","0.86","EUR","-"
"7203","TOYOTA MOTOR CORP","Consumer Discretionary","Equity","1,000.00","0.50","1,000.00","1.00","1.00","Japan","Tokyo Stock Exchange","JPY","150","JPY","-"
"USD","USD CASH","Cash and/or Derivatives","Cash","1,000.00","0.20","1,000.00","1.00","1.00","United States","-","USD","1.00","USD","-"
"ESZ6","S&P500 EMINI DEC 26","Cash and/or Derivatives","Futures","0.00","0.00","1,000.00","1.00","1.00","United States","CME","USD","1.00","USD","-"
 
"The content contained herein is owned or licensed by BlackRock."
'''


def response(text=SAMPLE, status=200):
    reply = mock.Mock(status_code=status, content=text.encode("utf-8"))
    reply.raise_for_status.side_effect = None if status == 200 else Exception(f"HTTP {status}")
    return reply


class ParseTests(TestCase):
    def test_equities_only_brought_back_to_100_percent(self):
        holdings = parse_holdings(SAMPLE)
        self.assertEqual(holdings.source, "iShares MSCI World ETF")
        self.assertEqual(holdings.as_of, datetime.date(2026, 12, 10))
        self.assertEqual(holdings.count, 4)  # liquidités et futures écartés
        self.assertAlmostEqual(holdings.areas["United States"], 0.9)  # 9 / 10
        self.assertAlmostEqual(holdings.areas["Japan"], 0.05)
        self.assertAlmostEqual(holdings.sectors["Information Technology"], 0.95)
        self.assertAlmostEqual(sum(holdings.areas.values()), 1)

    def test_unexpected_file_is_refused(self):
        for text in ("<html>page d'accueil</html>", "Ticker,Name\n\"A\",\"B\"\n"):
            with self.assertRaises(HoldingsError):
                parse_holdings(text)


@override_settings(FUNDS_FETCH=True)
class UpdateTests(TestCase):
    def test_every_fund_is_read_then_not_again_for_ten_minutes(self):
        with mock.patch("funds.ishares.requests.get", return_value=response()) as get:
            update = update_funds()
            self.assertEqual(sorted(update.updated), sorted(FUNDS))
            self.assertEqual(get.call_count, len(FUNDS))
            self.assertIn("/us/products/239696/", get.call_args_list[0].args[0])
            again = update_funds()
        self.assertEqual((again.updated, get.call_count), ([], len(FUNDS)))
        fund = Fund.objects.get(key="msci-world")
        self.assertEqual((fund.holdings, fund.as_of), (4, datetime.date(2026, 12, 10)))
        self.assertEqual(fund.exposures.filter(dimension="area").count(), 3)

    def test_error_keeps_what_is_stored(self):
        store("sp500", Holdings("ancien", datetime.date(2026, 1, 1), 2, {"United States": 1.0}, {"Energy": 1.0}))
        with mock.patch("funds.ishares.requests.get", side_effect=OSError("injoignable")):
            update = update_funds(["sp500"], force=True)
        self.assertEqual((update.errors, update.error), ({"sp500": "funds_unreachable"}, "funds_unreachable"))
        with mock.patch("funds.ishares.requests.get", return_value=response("<html></html>")):
            self.assertEqual(update_funds(["sp500"], force=True).error, "funds_invalid")
        self.assertEqual(Fund.objects.get(key="sp500").source, "ancien")

    def test_command(self):
        with mock.patch("funds.ishares.requests.get", return_value=response()):
            call_command("update_funds", stdout=mock.Mock(), stderr=mock.Mock())
        self.assertEqual(Fund.objects.count(), len(FUNDS))

    @override_settings(FUNDS_FETCH=False)
    def test_switched_off(self):
        with mock.patch("funds.ishares.requests.get") as get:
            update_funds(force=True)
        get.assert_not_called()


class ApiTests(SignedInTestCase):
    def test_catalog_without_composition_yet(self):
        body = self.client.get("/api/funds/").json()
        world = next(item for item in body["funds"] if item["key"] == "msci-world")
        self.assertEqual((world["index"], world["as_of"], world["exposures"]), ("MSCI World", None, {"area": [], "sector": []}))
        self.assertIn("cw8", world["tickers"])

    @override_settings(FUNDS_FETCH=True)
    def test_refresh_returns_the_composition(self):
        with mock.patch("funds.ishares.requests.get", return_value=response()):
            body = self.client.post("/api/funds/refresh/").json()
        world = next(item for item in body["funds"] if item["key"] == "msci-world")
        self.assertEqual(world["as_of"], "2026-12-10")
        self.assertEqual(world["exposures"]["area"][0], ["United States", 0.9])
        self.assertEqual(body["error"], "")

    def test_without_session_read_only(self):
        self.client.logout()
        self.assertEqual(self.client.get("/api/funds/").status_code, 200)  # données publiques (Charts en démo)
        self.assertEqual(self.client.post("/api/funds/refresh/").status_code, 401)
        self.assertEqual(self.client.post("/api/funds/refresh/").status_code, 401)
