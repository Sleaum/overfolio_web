import datetime
from io import StringIO
from unittest import mock

import requests
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone

from core.testing import SignedInTestCase

from .board import portfolio
from .investors import INVESTORS
from .models import LegendCheck, LegendReport
from .sec import display_name, list_reports, merge_filings, name_key, name_lines, parse_filing, ticker_index
from .update import seed_reports, update_legends

NAMESPACE = 'xmlns{0}="http://www.sec.gov/edgar/document/thirteenf/informationtable"'


def row(issuer, cusip, value, shares, title="COM", kind="SH", option="", prefix=""):
    tag = lambda name, text: f"<{prefix}{name}>{text}</{prefix}{name}>"  # noqa: E731
    amount = tag("shrsOrPrnAmt", tag("sshPrnamt", shares) + tag("sshPrnamtType", kind))
    return tag("infoTable", tag("nameOfIssuer", issuer) + tag("titleOfClass", title) + tag("cusip", cusip) + tag("value", value) + amount + (tag("putCall", option) if option else ""))


def filing(*rows, prefix="", amendment=""):
    """Forme d'un fichier de la SEC (page de garde, puis tableau), sociétés inventées."""
    cover = f"<XML><coverPage><amendmentType>{amendment}</amendmentType></coverPage></XML>" if amendment else "<XML><coverPage/></XML>"
    return f"<SEC-DOCUMENT>\n{cover}\n<TYPE>INFORMATION TABLE\n<XML>\n<{prefix}informationTable {NAMESPACE.format(':ns1' if prefix else '')}>{''.join(rows)}</{prefix}informationTable>\n</XML>"


def submissions(*items):
    return {"filings": {"recent": {"form": [i[0] for i in items], "accessionNumber": [i[1] for i in items], "reportDate": [i[2] for i in items], "filingDate": [i[3] for i in items]}}}


TICKERS = {
    "0": {"cik_str": 1, "ticker": "ACME", "title": "Acme National Railway Co"},
    "1": {"cik_str": 2, "ticker": "ZED-A", "title": "ZED HOLDINGS INC /DE/"},
    "2": {"cik_str": 2, "ticker": "ZED-PB", "title": "ZED HOLDINGS INC /DE/"},
}


class ReadingTests(SimpleTestCase):
    def test_lines_of_one_security_are_added_and_options_and_bonds_ignored(self):
        lines, amendment = parse_filing(
            filing(row("ACME", "AAAAAA101", 1000, 10), row("ACME", "AAAAAA101", 500, 5), row("ACME", "AAAAAA101", 9000, 90, option="Put"), row("ZED", "ZZZZZZ101", 800, 800, kind="PRN"))
        )
        self.assertEqual([(line["cusip"], line["value"], line["shares"]) for line in lines], [("AAAAAA101", 1500, 15)])
        self.assertEqual(amendment, "")

    def test_prefixed_xml_and_amounts_in_thousands(self):
        lines, _ = parse_filing(filing(row("ACME", "AAAAAA101", 250, 5000, prefix="ns1:"), row("ZED", "ZZZZZZ101", 90, 1000, prefix="ns1:"), prefix="ns1:"))
        self.assertEqual([line["value"] for line in lines], [250_000, 90_000])

    def test_no_table(self):
        with self.assertRaises(ValueError):
            parse_filing("<html>Undeclared Automated Tool</html>")

    def test_amendments(self):
        first = parse_filing(filing(row("ACME", "AAAAAA101", 1000, 10)))
        more = parse_filing(filing(row("ZED", "ZZZZZZ101", 5000, 10), amendment="NEW HOLDINGS"))
        again = parse_filing(filing(row("ACME", "AAAAAA101", 700, 7), amendment="RESTATEMENT"))
        self.assertEqual([line["issuer"] for line in merge_filings([first, more])], ["ZED", "ACME"])
        self.assertEqual([line["value"] for line in merge_filings([first, again])], [700])

    def test_reports_by_quarter_original_first(self):
        payload = submissions(
            ("13F-HR/A", "0000000001-26-000004", "2026-06-30", "2026-11-16"),
            ("4", "0000000001-26-000009", "2026-09-30", "2026-11-17"),
            ("13F-HR", "0000000001-26-000003", "2026-09-30", "2026-11-16"),
            ("13F-HR", "0000000001-26-000002", "2026-06-30", "2026-08-14"),
            ("13F-HR", "0000000001-26-000001", "2026-03-31", "2026-05-15"),
        )
        reports = list_reports(payload)
        self.assertEqual([period.isoformat() for period, _ in reports], ["2026-09-30", "2026-06-30"])
        self.assertEqual([accession for _, accession in reports[1][1]], ["0000000001-26-000002", "0000000001-26-000004"])

    def test_names_and_tickers(self):
        self.assertEqual(name_key("CANADIAN NATL RY CO"), name_key("Canadian National Railway Co"))
        self.assertEqual(display_name("BANK OF AMER CORP"), "Bank of America")
        lines = [{"issuer": "ACME NATL RY CO", "title": "COM", "cusip": "A"}, {"issuer": "ZED HLDGS INC", "title": "CL A", "cusip": "Z"}, {"issuer": "ISHARES INC", "title": "MSCI STH KOR ETF", "cusip": "I"}]
        named = name_lines(lines, ticker_index(TICKERS))
        self.assertEqual([(line["name"], line["tickers"]) for line in named], [("Acme National Railway", ["ACME"]), ("Zed", ["ZED.A"]), ("iShares MSCI STH KOR ETF", [])])


def report(period, *lines):
    return LegendReport(investor="x", period=datetime.date.fromisoformat(period), filed=datetime.date(2026, 11, 16), lines=[
        {"cusip": cusip, "issuer": name, "title": "COM", "name": name, "tickers": [name], "value": value, "shares": shares} for name, cusip, value, shares in lines
    ])


class BoardTests(SimpleTestCase):
    def test_moves_follow_shares_not_prices(self):
        last = report("2026-09-30", ("Same", "SAMESA101", 4000, 10), ("More", "MOREMO101", 3000, 15), ("Less", "LESSLE101", 2000, 5), ("New", "NEWNEW101", 1000, 1))
        before = report("2026-06-30", ("Same", "SAMESA101", 1000, 10), ("More", "MOREMO101", 2000, 10), ("Less", "LESSLE101", 4000, 10), ("Gone", "GONEGO101", 3000, 1))
        result = portfolio([last, before])
        self.assertEqual([(p["name"], p["share"], p["move"], p["change"]) for p in result["positions"]], [("Same", 0.4, "same", 0), ("More", 0.3, "add", 0.5), ("Less", 0.2, "cut", -0.5), ("New", 0.1, "new", None)])
        self.assertEqual(result["sold"], [{"id": "GONEGO", "name": "Gone", "share": 0.3}])

    def test_share_classes_are_one_company(self):
        last = report("2026-09-30", ("Duo", "DUODUO101", 1000, 10), ("Duo", "DUODUO202", 1000, 10))
        before = report("2026-06-30", ("Duo", "DUODUO101", 1000, 10))
        position, = portfolio([last, before])["positions"]
        self.assertEqual((position["share"], position["move"], position["change"]), (1, "add", 1))

    def test_split_is_not_a_purchase(self):
        last = report("2026-09-30", ("Split", "SPLITS101", 1050, 100))
        self.assertEqual(portfolio([last, report("2026-06-30", ("Split", "SPLITS101", 1000, 10))])["positions"][0]["move"], "same")
        # Dix fois plus d'actions au même cours : un achat
        self.assertEqual(portfolio([last, report("2026-06-30", ("Split", "SPLITS101", 105, 10))])["positions"][0]["change"], 9)

    def test_first_quarter_has_no_moves(self):
        result = portfolio([report("2026-09-30", ("Solo", "SOLOSO101", 1000, 10))])
        self.assertEqual((result["previous"], result["positions"][0]["move"], result["sold"]), (None, "", []))


class Answer:
    def __init__(self, payload):
        self.payload = payload
        self.text = payload if isinstance(payload, str) else ""

    def raise_for_status(self):
        pass

    def json(self):
        return self.payload


@override_settings(LEGENDS_FETCH=True, SEC_CONTACT="contact@example.com")
@mock.patch("legends.update.PAUSE", 0)
@mock.patch("legends.update.INVESTORS", {"buffett": INVESTORS["buffett"]})
class UpdateTests(TestCase):
    NOW = datetime.datetime(2027, 2, 17, 8, tzinfo=datetime.timezone.utc)

    def sec(self, calls, accession="0000000001-27-000001"):
        def get(session, url, timeout):
            calls.append((url, session.headers["User-Agent"]))
            if "submissions" in url:
                return Answer(submissions(("13F-HR", accession, "2026-12-31", "2027-02-16")))
            return Answer(TICKERS if url.endswith(".json") else filing(row("ACME NATL RY CO", "AAAAAA101", 1000, 10)))

        return mock.patch("requests.Session.get", autospec=True, side_effect=get)

    def test_new_quarter_is_saved_once(self):
        calls = []
        with self.sec(calls):
            self.assertEqual(update_legends(now=self.NOW), {"buffett": 1})
            self.assertEqual(len(calls), 3)  # liste, déclaration, symboles
            self.assertIn("contact@example.com", calls[0][1])
            self.assertEqual(update_legends(now=self.NOW + datetime.timedelta(hours=5)), {})
            self.assertEqual(update_legends(now=self.NOW + datetime.timedelta(days=2)), {"buffett": 0})
        self.assertEqual(len(calls), 4)  # le surlendemain : la liste seulement
        self.assertEqual(LegendReport.objects.get().lines[0]["name"], "Acme National Railway")

    def test_failure_keeps_what_is_known_and_waits_an_hour(self):
        with mock.patch("requests.Session.get", side_effect=requests.ConnectionError) as get:
            self.assertEqual(update_legends(now=self.NOW), {"buffett": "legends_unreachable"})
            self.assertEqual(update_legends(now=self.NOW + datetime.timedelta(minutes=30)), {})
        self.assertEqual(get.call_count, 1)
        self.assertEqual(LegendCheck.objects.get().error, "legends_unreachable")
        with self.sec([]):
            self.assertEqual(update_legends(now=self.NOW + datetime.timedelta(hours=2)), {"buffett": 1})
        self.assertEqual(LegendCheck.objects.get().error, "")

    def test_unreadable_filing(self):
        answers = [Answer(submissions(("13F-HR", "0000000001-27-000001", "2026-12-31", "2027-02-16"))), Answer("<html></html>")]
        with mock.patch("requests.Session.get", side_effect=answers):
            self.assertEqual(update_legends(now=self.NOW), {"buffett": "legends_invalid"})
        self.assertFalse(LegendReport.objects.exists())

    def test_nothing_is_read_without_a_contact(self):
        with override_settings(SEC_CONTACT=""), mock.patch("requests.Session.get") as get:
            self.assertEqual(update_legends(), {})
            errors = StringIO()
            call_command("update_legends", stderr=errors)
        get.assert_not_called()
        self.assertIn("SEC_CONTACT", errors.getvalue())


class ApiTests(SignedInTestCase):
    def test_seed_then_saved_quarter(self):
        self.assertEqual(set(seed_reports()), set(INVESTORS))
        body = self.client.get("/api/legends/").json()
        self.assertEqual([item["key"] for item in body["investors"]], list(INVESTORS))
        for item in body["investors"]:
            self.assertAlmostEqual(sum(position["share"] for position in item["positions"]), 1, places=3)
        LegendReport.objects.create(investor="buffett", period=datetime.date(2099, 3, 31), filed=datetime.date(2099, 5, 15), lines=[
            {"cusip": "AAAAAA101", "issuer": "ACME", "title": "COM", "name": "Acme", "tickers": ["ACME"], "value": 1000, "shares": 10}
        ])
        LegendCheck.objects.create(investor="buffett", updated_at=timezone.now(), error="legends_unreachable")
        body = self.client.get("/api/legends/").json()
        self.assertEqual((body["investors"][0]["period"], body["investors"][0]["positions"][0]["move"]), ("2099-03-31", "new"))
        self.assertEqual(body["error"], "legends_unreachable")
        self.assertTrue(body["updated"])

    def test_session_required(self):
        self.client.logout()
        self.assertEqual(self.client.get("/api/legends/").status_code, 401)
