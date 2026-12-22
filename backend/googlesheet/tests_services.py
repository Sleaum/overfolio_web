"""Erreurs de gspread et de requests traduites en SheetAPIError : mêmes codes, messages et paramètres partout."""
import datetime
import io
from types import MappingProxyType
from unittest import mock

import gspread
import openpyxl
from django.test import TestCase
from requests.exceptions import ConnectionError as RequestsConnectionError

from . import config, services
from .schema import to_number
from .services import SheetAPIError, SheetNotFound, detect_currency


def api_error(message="quota dépassé"):
    response = mock.Mock()
    response.json.return_value = {"error": {"code": 429, "message": message, "status": "RESOURCE_EXHAUSTED"}}
    return gspread.exceptions.APIError(response)


API_DETAIL = "APIError: [429]: quota dépassé"


class GoogleErrorTranslationTests(TestCase):
    def assert_api_error(self, call):
        with self.assertRaises(SheetAPIError) as caught:
            call()
        error = caught.exception
        self.assertEqual(error.status, 502)
        self.assertEqual(error.code, "google_api_error")
        self.assertEqual(str(error), f"Erreur de l'API Google Sheets : {API_DETAIL}")
        self.assertEqual(error.params, {"detail": API_DETAIL})

    def assert_unreachable(self, call):
        with self.assertRaises(SheetAPIError) as caught:
            call()
        error = caught.exception
        self.assertEqual(error.code, "google_unreachable")
        self.assertEqual(str(error), "Google Sheets est injoignable : réseau coupé")
        self.assertEqual(error.params, {"detail": "réseau coupé"})

    def spreadsheet(self, side_effect):
        sheet = mock.Mock(spec=["worksheets", "worksheet", "get_worksheet"])
        sheet.worksheets.side_effect = side_effect
        sheet.worksheet.side_effect = side_effect
        return sheet

    def test_worksheet_titles(self):
        self.assert_api_error(lambda: services.worksheet_titles(self.spreadsheet(api_error())))
        self.assert_unreachable(lambda: services.worksheet_titles(self.spreadsheet(RequestsConnectionError("réseau coupé"))))

    def test_read_worksheet_values(self):
        self.assert_api_error(lambda: services.read_worksheet_values(self.spreadsheet(api_error()), "portfolio"))
        self.assert_unreachable(
            lambda: services.read_worksheet_values(self.spreadsheet(RequestsConnectionError("réseau coupé")), "portfolio")
        )

    def test_read_worksheet_values_keeps_its_own_errors(self):
        missing = self.spreadsheet(gspread.exceptions.WorksheetNotFound("portfolio"))
        with self.assertRaises(SheetNotFound) as caught:
            services.read_worksheet_values(missing, "portfolio")
        self.assertEqual((caught.exception.code, caught.exception.params), ("tab_not_found", {"tab": "portfolio"}))

        empty = mock.Mock(spec=["get_worksheet"])
        empty.get_worksheet.return_value = None
        with self.assertRaises(SheetNotFound) as caught:
            services.read_worksheet_values(empty)
        self.assertEqual(caught.exception.code, "no_tabs")

    def test_open_spreadsheet_without_access(self):
        settings = config.SheetSettings(None, "page", MappingProxyType({**config.default_values(), "method": ""}))
        self.assertEqual(settings.mode, "none")
        with self.assertRaises(services.SheetConfigError) as caught:
            services.open_spreadsheet(settings)
        self.assertEqual(caught.exception.code, "no_access_configured")

    def test_open_google_account_spreadsheet(self):
        for side_effect, check in ((api_error(), self.assert_api_error), (RequestsConnectionError("réseau coupé"), self.assert_unreachable)):
            client = mock.Mock()
            client.open_by_key.side_effect = side_effect
            with mock.patch("accounts.drive.fresh_credentials"), mock.patch.object(services.gspread, "authorize", return_value=client):
                check(lambda: services.open_google_account_spreadsheet(object(), "id-choisi"))

    def test_open_public_spreadsheet(self):
        with mock.patch.object(services.requests, "get", side_effect=RequestsConnectionError("réseau coupé")):
            self.assert_unreachable(lambda: services.open_public_spreadsheet("id-public"))

    def test_google_account_errors_do_not_log_google_message(self):
        """Mode compte Google : la réponse de Google, qui peut parler du document de la personne, reste hors des logs."""
        client = mock.Mock()
        client.open_by_key.side_effect = api_error("Document « Patrimoine Alice » : accès refusé")
        with mock.patch("accounts.drive.fresh_credentials"), mock.patch.object(services.gspread, "authorize", return_value=client):
            with self.assertLogs("googlesheet.services", level="WARNING") as logs, self.assertRaises(SheetAPIError):
                services.open_google_account_spreadsheet(object(), "id-choisi")
        self.assertNotIn("Alice", "\n".join(logs.output))

    def test_no_google_message_in_logs_whatever_the_mode(self):
        """Lecture d'un onglet et ouverture d'une feuille publique : seulement le type d'erreur et le code HTTP."""
        spreadsheet = mock.Mock()
        spreadsheet.worksheet.side_effect = api_error("Onglet « Patrimoine Alice » protégé")
        with self.assertLogs("googlesheet.services", level="WARNING") as logs, self.assertRaises(SheetAPIError):
            services.read_worksheet_values(spreadsheet, "portfolio")
        with mock.patch.object(services.requests, "get", side_effect=RequestsConnectionError("https://docs.google.com/… document Alice")):
            with self.assertLogs("googlesheet.services", level="WARNING") as more, self.assertRaises(SheetAPIError):
                services.open_public_spreadsheet("id-alice")
        output = "\n".join(logs.output + more.output)
        self.assertNotIn("Alice", output)
        self.assertIn("HTTP 429", output)


class DetectCurrencyTests(TestCase):
    def test_detect_currency(self):
        values = [["Total", "", "EUR", "", "", "THB"], ["Date", "Asset", "x", "y", "Envelope", "Assets Master Currency"]]
        self.assertEqual(detect_currency(values, 2, values[1]), "THB")  # la plus proche de la colonne des montants
        self.assertEqual(detect_currency([["Date", "Assets Master Currency"]], 1, ["Date", "Assets Master Currency"]), "EUR")
        self.assertEqual(detect_currency([["usd"], ["Date", "Assets Master Currency"]], 2, []), "USD")


class DatedValuesTests(TestCase):
    """Dates lues avec un compte Google : les mêmes qu'avec le lien public, quel que soit leur format d'affichage."""

    def read(self, shown, serials):
        worksheet = mock.Mock()
        worksheet.get_all_values.side_effect = lambda value_render_option, date_time_render_option: (
            serials if date_time_render_option == "SERIAL_NUMBER" else shown
        )
        return services._read_values(worksheet)

    def test_dates_do_not_depend_on_the_display_format(self):
        header = ["Date", "Ticker", "Quantity"]
        # 1er juillet et 26 décembre 2026, affichés à l'américaine, à la française, en lettres, puis en ISO
        for july, december in [
            ("7/1/2026", "12/26/2026"),
            ("01/07/2026", "26/12/2026"),
            ("1 juil. 2026", "26 déc. 26"),
            ("2026-07-01", "2026-12-26"),
        ]:
            with self.subTest(july=july):
                values = self.read(
                    [header, [july, "AAA", 46204], [december, "BBB", 3]],
                    [header, [46204, "AAA", 46204], [46382.75, "BBB", 3]],
                )
                self.assertEqual(values, [header, ["2026-07-01", "AAA", 46204], ["2026-12-26", "BBB", 3]])

    def test_same_date_as_the_public_link(self):
        day = datetime.datetime(2026, 7, 1)
        self.assertEqual(self.read([["7/1/2026"]], [[46204]]), [[services._public_cell(day)]])

    def test_other_cells_are_left_alone(self):
        shown = [["1:30:00", "#N/A", services.LOADING, "", "note", True], ["seule"]]
        serials = [[0.0625, 46204, 46204, 46204, "note", True]]
        self.assertEqual(self.read(shown, serials), shown)


class PercentCellTests(TestCase):
    """Taux et frais : même valeur en %, que la cellule soit au format pourcentage ou un simple nombre."""

    HEADER = ["Instrument", "Fees", "Taux", "Quantity"]

    def test_google_account(self):
        raw = [["", "", "", 0.5], self.HEADER, ["Fonds", 0.012, "", 0.5], ["ETF", 0.2, "", 3], ["Prêt", "", 0.002, 1]]
        shown = [["", "", "", "50%"], self.HEADER, ["Fonds", "1.20%", "", "50%"], ["ETF", "0.2", "", "3"], ["Prêt", "", "0,2 %", "1"]]
        worksheet = mock.Mock()
        worksheet.get_all_values.side_effect = lambda value_render_option, date_time_render_option=None: [
            list(row) for row in (shown if value_render_option == "FORMATTED_VALUE" else raw)
        ]
        values = services._read_values(worksheet)
        self.assertEqual(values[2:], [["Fonds", "1.2%", "", 0.5], ["ETF", 0.2, "", 3], ["Prêt", "", "0.2%", 1]])
        self.assertEqual([to_number(cell) for cell in (values[2][1], values[3][1], values[4][2])], [1.2, 0.2, 0.2])

    def test_no_third_read_without_such_a_column(self):
        worksheet = mock.Mock()
        worksheet.get_all_values.return_value = [["Date", "Quantity"], ["2026-12-05", 0.5]]
        services._read_values(worksheet)
        self.assertEqual(worksheet.get_all_values.call_count, 2)

    def test_excel_file(self):
        book = openpyxl.Workbook()
        sheet = book.active
        for row in (self.HEADER, ["Fonds", 0.012, None, 0.5], ["ETF", 0.2, None, 3], ["Prêt", None, 0.002, 1]):
            sheet.append(row)
        sheet["B2"].number_format = "0.00%"
        sheet["C4"].number_format = "0.0%"
        sheet["D2"].number_format = "0%"
        content = io.BytesIO()
        book.save(content)
        values = services.WorkbookSpreadsheet(content.getvalue()).values()
        self.assertEqual(values[1:], [["Fonds", "1.2%", "", 0.5], ["ETF", 0.2, "", 3], ["Prêt", "", "0.2%", 1]])
