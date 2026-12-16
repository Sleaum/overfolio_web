import json
from unittest import mock

from django.test import TestCase

from core.testing import SignedInTestCase

from . import config
from .models import SheetConfig

# Feuille enregistrée par le compte de test (core/testing.py)
SHEET_CONFIG = {"sheet_id": "id-env", "sync_tabs": "portfolio,stock"}


class SheetConfigTests(SignedInTestCase):
    sheet = SHEET_CONFIG
    url = "/api/sheet-config/"

    def put(self, data):
        return self.client.put(self.url, json.dumps(data), content_type="application/json")

    def form(self, **changes):
        values = dict(self.client.get(self.url).json()["values"])
        values.update(changes)
        return values

    def test_saved_configuration_is_read(self):
        body = self.client.get(self.url).json()
        self.assertEqual(body["source"], "page")
        self.assertEqual(body["mode"], "public_link")
        self.assertEqual(body["values"], {"sheet_id": "id-env", "doc_name": "", "sync_tabs": "portfolio,stock"})
        # Plus de compte de service ni de configuration du site : ni champs, ni portée, ni valeurs du .env
        for gone in ("private_key_set", "account", "scope", "env"):
            self.assertNotIn(gone, body)

    def test_nothing_configured_for_a_new_account(self):
        SheetConfig.objects.filter(user=self.user).delete()
        with mock.patch.dict("os.environ", {"GOOGLE_SHEET_ID": "id-du-env", "SHEET_SYNC_TABS": "budget"}):
            body = self.client.get(self.url).json()  # le .env ne s'applique jamais
        self.assertEqual((body["source"], body["mode"]), ("none", "none"))
        self.assertEqual(body["values"], {"sheet_id": "", "doc_name": "", "sync_tabs": ",".join(config.DEFAULT_TABS)})

    def test_saved_values_replace_previous_ones(self):
        response = self.put(
            self.form(sheet_id="https://docs.google.com/spreadsheets/d/abc_123-XY/edit#gid=0", sync_tabs=" budget , inout ,")
        )
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual(body["source"], "page")
        self.assertEqual(body["values"]["sheet_id"], "abc_123-XY")
        self.assertEqual(config.load_settings(self.user).tabs, ["budget", "inout"])

    def test_old_service_account_fields_are_ignored(self):
        response = self.put(self.form(client_email="x@projet.iam.gserviceaccount.com", private_key="cle", clear_credentials=True))
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["mode"], "public_link")

    def test_public_link_has_no_document_name(self):
        """Le nom ne servait qu'à chercher la feuille avec un compte de service : en lien public, il est vidé."""
        body = self.put(self.form(doc_name="overfolio")).json()
        self.assertEqual(body["values"]["doc_name"], "")

    def test_invalid_form_is_rejected(self):
        response = self.put(self.form(sheet_id="", sync_tabs=" , "))
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["field_codes"], {"sheet_id": "sheet_link_required", "sync_tabs": "sync_tabs_required"})
        self.assertEqual(SheetConfig.objects.get(user=self.user).sheet_id, "id-env")  # rien de changé

    def test_reset_clears_everything(self):
        self.put(self.form(sheet_id="autre-id"))
        body = self.client.delete(self.url).json()
        self.assertEqual((body["source"], body["mode"]), ("none", "none"))
        self.assertEqual(config.load_settings(self.user).sheet_id, "")

    def test_each_account_has_its_own_configuration(self):
        from core.testing import make_user

        other = make_user("autre@example.com")
        self.client.force_login(other)
        self.assertEqual(self.client.get(self.url).json()["mode"], "none")
        self.put({"sheet_id": "id-autre", "sync_tabs": "portfolio"})
        self.assertEqual(config.load_settings(self.user).sheet_id, "id-env")  # celle du premier compte ne change pas

    def test_sync_uses_saved_tabs(self):
        self.put(self.form(sync_tabs="budget"))
        self.assertEqual(self.client.post("/api/data/portfolio/sync/").status_code, 404)


class SyncAllTests(SignedInTestCase):
    sheet = SHEET_CONFIG
    url = "/api/data/sync/"

    def setUp(self):
        super().setUp()
        from django.core.cache import cache

        cache.clear()

    def fake_sync(self, *results):
        return mock.patch("googlesheet.data_views.sync_sheets", return_value=list(results))

    def test_all_tabs_are_synced(self):
        from .sync import TabResult

        with self.fake_sync(
            TabResult(tab="portfolio", ok=True, saved=True, rows=41),
            TabResult(tab="stock", ok=True, saved=True, rows=12),
        ) as sync:
            response = self.client.post(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(sync.call_args.kwargs.get("tabs"), None)  # pas de filtre : toute la liste
        body = response.json()
        self.assertEqual((body["saved"], body["failed"]), (2, 0))
        self.assertEqual([t["name"] for t in body["tabs"]], ["portfolio", "stock"])

    def test_partial_failure_is_reported(self):
        from .sync import TabResult

        with self.fake_sync(
            TabResult(tab="portfolio", ok=True, saved=True, rows=41),
            TabResult(tab="stock", message="onglet introuvable"),
        ):
            body = self.client.post(self.url).json()
        self.assertEqual((body["saved"], body["failed"]), (1, 1))
        self.assertEqual(body["tabs"][1]["message"], "onglet introuvable")

    def test_total_failure_returns_502_and_releases_lock(self):
        from .sync import TabResult

        with self.fake_sync(TabResult(tab="portfolio", message="boom")):
            self.assertEqual(self.client.post(self.url).status_code, 502)
            self.assertEqual(self.client.post(self.url).status_code, 502)  # pas de 429 : le verrou est libéré

    def test_second_click_is_throttled(self):
        from .sync import TabResult

        with self.fake_sync(TabResult(tab="portfolio", ok=True, saved=True, rows=1)):
            self.assertEqual(self.client.post(self.url).status_code, 200)
            self.assertEqual(self.client.post(self.url).status_code, 429)

    def test_get_is_refused(self):
        self.assertEqual(self.client.get(self.url).status_code, 405)


# ---------- Lecture par lien public (solution 1) ----------

PUBLIC_SHEET = {**SHEET_CONFIG, "sheet_id": "id-public"}


def xlsx_bytes():
    """Fichier Excel comme celui qu'exporte Google : une ligne de synthèse au-dessus de l'en-tête."""
    import datetime
    import io

    import openpyxl

    book = openpyxl.Workbook()
    sheet = book.active
    sheet.title = "portfolio"
    sheet.append(["Total", 1234.5, None, None])
    sheet.append(["Date", "Asset", "Instrument", "Assets Master Currency"])
    sheet.append([datetime.datetime(2026, 11, 14), "public equity", "MSCI World", 52000.0])
    sheet.append([datetime.datetime(2026, 11, 14), "fiat", "Livret", 1234.56])
    book.create_sheet("budget").append(["Source", "Destination", "Valeur"])
    buffer = io.BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def fake_download(content, status=200):
    response = mock.Mock(status_code=status)
    response.raw.read.return_value = content
    return mock.patch("googlesheet.services.requests.get", return_value=response)


class PublicLinkTests(SignedInTestCase):
    sheet = PUBLIC_SHEET
    def setUp(self):
        super().setUp()
        from django.core.cache import cache

        cache.clear()

    def test_mode_depends_on_the_link(self):
        self.assertEqual(config.load_settings(self.user).mode, "public_link")
        SheetConfig.objects.filter(user=self.user).update(sheet_id="")
        self.assertEqual(config.load_settings(self.user).mode, "none")
        self.assertEqual(self.client.get("/api/sheet-config/").json()["mode"], "none")

    def test_public_sheet_is_read_like_the_api(self):
        from .models import SheetTable
        from .sync import sync_sheets

        with fake_download(xlsx_bytes()) as get:
            results = sync_sheets(config.load_settings(self.user), tabs=["portfolio", "absent"])
        self.assertIn("id-public/export?format=xlsx", get.call_args[0][0])
        self.assertEqual([r.ok for r in results], [True, False])
        self.assertEqual(results[1].code, "tab_not_found")
        table = SheetTable.objects.get(name="portfolio")
        self.assertEqual(table.header_row, 2)  # ligne de synthèse ignorée
        rows = list(table.rows.order_by("position").values_list("data", flat=True))
        self.assertEqual(rows[0], {"Date": "2026-11-14", "Asset": "public equity", "Instrument": "MSCI World", "Assets Master Currency": 52000})
        self.assertEqual(rows[1]["Assets Master Currency"], 1234.56)

    def test_private_sheet_gives_a_clear_error(self):
        with fake_download(b"<!DOCTYPE html><html>connexion</html>"):
            response = self.client.post("/api/data/sync/")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["code"], "sheet_not_public")

    def test_tabs_are_listed(self):
        with fake_download(xlsx_bytes()):
            body = self.client.get("/api/sheet-config/tabs/").json()
        self.assertEqual(body["tabs"], ["portfolio", "budget"])
        self.assertEqual(body["mode"], "public_link")

    def test_link_alone_can_be_saved(self):
        response = self.client.put(
            "/api/sheet-config/",
            json.dumps({"sheet_id": "https://docs.google.com/spreadsheets/d/xyz/edit?usp=sharing", "sync_tabs": "portfolio"}),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["mode"], "public_link")
        self.assertEqual(config.load_settings(self.user).sheet_id, "xyz")

    def test_link_is_required(self):
        response = self.client.put("/api/sheet-config/", json.dumps({"sheet_id": "", "sync_tabs": "portfolio"}), content_type="application/json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["field_codes"], {"sheet_id": "sheet_link_required"})


class OtherDocumentTests(SignedInTestCase):
    """Feuille changée sur la page : les tables de l'ancien document ne restent pas en base."""
    sheet = PUBLIC_SHEET

    def setUp(self):
        super().setUp()
        from django.core.cache import cache

        from .models import SheetRow, SheetTable

        cache.clear()
        old = SheetTable.objects.create(user=self.user, name="ancien_onglet", source="id-ancien", columns=["A"], row_count=1)
        SheetRow.objects.create(table=old, position=0, data={"A": 1})
        SheetTable.objects.create(user=self.user, name="budget", source="id-ancien", columns=["A"], row_count=1)

    def test_tables_of_another_document_are_removed(self):
        from .models import SheetRow, SheetTable

        with fake_download(xlsx_bytes()):
            response = self.client.post("/api/data/sync/")
        body = response.json()
        self.assertEqual(response.status_code, 200, body)
        # « budget » est vide dans le nouveau document : ses données venaient de l'ancien, retirées aussi
        self.assertEqual(body["removed"], ["ancien_onglet", "budget"])
        self.assertEqual(sorted(SheetTable.objects.values_list("name", flat=True)), ["portfolio"])
        self.assertEqual(set(SheetTable.objects.values_list("source", flat=True)), {"id-public"})
        self.assertFalse(SheetRow.objects.filter(table__name="ancien_onglet").exists())

    def test_failed_tab_of_the_same_document_keeps_its_data(self):
        from .models import SheetTable

        SheetTable.objects.create(user=self.user, name="inout", source="id-public", columns=["A"], row_count=3)
        with fake_download(xlsx_bytes()):
            body = self.client.post("/api/data/sync/").json()
        self.assertNotIn("inout", body["removed"])  # absent de la feuille ce coup-ci, mais même document
        self.assertEqual(SheetTable.objects.get(name="inout").row_count, 3)

    def test_table_list_tells_which_tables_come_from_the_configured_document(self):
        from .models import SheetTable

        SheetTable.objects.create(user=self.user, name="portfolio", source="id-public", columns=["A"], row_count=2)
        SheetTable.objects.create(user=self.user, name="stock", source="", columns=["A"], row_count=2)  # source inconnue : à jour
        current = {row["name"]: row["current"] for row in self.client.get("/api/data/").json()}
        self.assertEqual(current, {"portfolio": True, "stock": True, "ancien_onglet": False, "budget": False})

    def test_nothing_is_removed_if_the_document_cannot_be_opened(self):
        from .models import SheetTable

        with fake_download(b"<html>connexion</html>"):
            self.client.post("/api/data/sync/")
        self.assertEqual(SheetTable.objects.count(), 2)


class AtomicSaveTests(SignedInTestCase):
    """Une écriture qui échoue en cours de route ne laisse pas un onglet vidé ou à moitié remplacé."""
    sheet = PUBLIC_SHEET

    def test_failed_write_keeps_previous_rows(self):
        import datetime

        from django.db import DatabaseError
        from django.utils import timezone

        from .models import SheetRow, SheetTable
        from .sync import sync_sheets

        synced_at = timezone.make_aware(datetime.datetime(2026, 1, 2, 3, 4, 5))
        # Trois lignes, quand la feuille simulée en a deux : un row_count remplacé se verrait
        old_rows = [{"Asset": f"ancien {i}"} for i in range(1, 4)]
        table = SheetTable.objects.create(user=self.user, 
            name="portfolio", source="id-public", columns=["Asset"], row_count=3, synced_at=synced_at
        )
        SheetRow.objects.bulk_create([SheetRow(table=table, position=i, data=row) for i, row in enumerate(old_rows)])

        with fake_download(xlsx_bytes()), mock.patch.object(
            SheetRow.objects, "bulk_create", side_effect=DatabaseError("panne simulée")
        ), self.assertLogs("googlesheet.sync", level="ERROR"):
            results = sync_sheets(config.load_settings(self.user), tabs=["portfolio"])

        self.assertEqual(results[0].code, "database_error")
        self.assertFalse(results[0].saved)
        table.refresh_from_db()
        self.assertEqual(table.row_count, 3)
        self.assertEqual(table.columns, ["Asset"])
        self.assertEqual(table.synced_at, synced_at)
        self.assertEqual(list(table.rows.values_list("data", flat=True)), old_rows)


class SaveTabsTests(SignedInTestCase):
    sheet = SHEET_CONFIG
    url = "/api/sheet-config/tabs/"

    def put(self, data):
        return self.client.put(self.url, json.dumps(data), content_type="application/json")

    def test_tabs_alone_are_saved_and_access_is_unchanged(self):
        response = self.put({"sync_tabs": " portfolio ,budget,"})
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual(body["values"]["sync_tabs"], "portfolio,budget")
        self.assertEqual(body["mode"], "public_link")  # le lien enregistré ne change pas
        self.assertEqual(config.load_settings(self.user).tabs, ["portfolio", "budget"])

    def test_tabs_without_a_sheet_configure_nothing_else(self):
        SheetConfig.objects.filter(user=self.user).delete()
        body = self.put({"sync_tabs": "budget"}).json()
        self.assertEqual((body["mode"], body["values"]["sync_tabs"]), ("none", "budget"))

    def test_empty_list_is_refused(self):
        response = self.put({"sync_tabs": " , "})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["field_codes"], {"sync_tabs": "sync_tabs_required"})
        self.assertEqual(SheetConfig.objects.get(user=self.user).sync_tabs, "portfolio,stock")  # rien de changé

    def test_connection_form_keeps_the_tabs(self):
        self.put({"sync_tabs": "budget"})
        values = dict(self.client.get("/api/sheet-config/").json()["values"])
        values.pop("sync_tabs")
        response = self.client.put("/api/sheet-config/", json.dumps(values), content_type="application/json")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(config.load_settings(self.user).tabs, ["budget"])


class SheetTemplateTests(SignedInTestCase):
    """Lien « Copier le modèle » de la page Tutorial (SHEET_TEMPLATE_URL)."""

    ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-xy"

    def url(self, value):
        from unittest import mock

        from googlesheet.config import template_copy_url

        with mock.patch.dict("os.environ", {"SHEET_TEMPLATE_URL": value}):
            return template_copy_url()

    def test_link_or_id_gives_the_copy_link(self):
        expected = f"https://docs.google.com/spreadsheets/d/{self.ID}/copy"
        self.assertEqual(self.url(f"https://docs.google.com/spreadsheets/d/{self.ID}/edit?usp=sharing#gid=0"), expected)
        self.assertEqual(self.url(self.ID), expected)

    def test_missing_or_odd_value_gives_nothing(self):
        for value in ("", "pas un lien", "https://evil.example/d/x", f"{self.ID}/../autre", "javascript:alert(1)"):
            self.assertIsNone(self.url(value), value)

    def test_me_sends_it_to_the_site(self):
        from unittest import mock

        with mock.patch.dict("os.environ", {"SHEET_TEMPLATE_URL": self.ID}):
            body = self.client.get("/api/auth/me/").json()
        self.assertEqual(body["sheet_template"], f"https://docs.google.com/spreadsheets/d/{self.ID}/copy")


class FormulasNotReadyTests(SignedInTestCase):
    """Feuille lue en plein recalcul (« Loading... », #N/A) : relue, et jamais écrite si tous ses montants sont vides."""

    sheet = PUBLIC_SHEET
    HEADER = ["Asset", "Instrument", "Assets Master Currency"]

    def grid(self, *amounts):
        return [self.HEADER] + [["public equity", f"ligne {i}", amount] for i, amount in enumerate(amounts)]

    def sync(self, *grids):
        from .sync import sync_sheets

        with mock.patch("googlesheet.sync.open_spreadsheet"), mock.patch(
            "googlesheet.sync.read_worksheet_values", side_effect=list(grids)
        ) as read, mock.patch("googlesheet.sync.time.sleep") as sleep:
            results = sync_sheets(config.load_settings(self.user), tabs=["portfolio"])
        return results[0], read, sleep

    def amounts(self):
        from .models import SheetTable

        return [row["Assets Master Currency"] for row in SheetTable.objects.get(name="portfolio").rows.values_list("data", flat=True)]

    def test_loading_is_read_again(self):
        result, read, sleep = self.sync(self.grid("Loading...", 200), self.grid(100, 200))
        self.assertTrue(result.saved)
        self.assertEqual(read.call_count, 2)
        sleep.assert_called_once_with(3)
        self.assertEqual(self.amounts(), [100, 200])

    def test_all_amounts_lost_keeps_the_previous_table(self):
        self.sync(self.grid(100, 200))
        with self.assertLogs("googlesheet.sync", level="WARNING"):
            result, _, _ = self.sync(self.grid("#N/A", "#N/A"))
        self.assertEqual((result.saved, result.code), (False, "amounts_not_ready"))
        self.assertEqual(self.amounts(), [100, 200])  # les graphiques gardent leurs données

    def test_first_sync_or_real_zero_amounts_are_written(self):
        result, _, _ = self.sync(self.grid("", ""))  # rien en base : rien à protéger
        self.assertTrue(result.saved)
        self.sync(self.grid(100, 200))
        with self.assertLogs("googlesheet.sync", level="WARNING"):  # une seule ligne en erreur : écrite, signalée
            result, _, _ = self.sync(self.grid(100, "#N/A"))
        self.assertTrue(result.saved)
