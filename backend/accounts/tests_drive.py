import json
from contextlib import contextmanager
from unittest import mock
from urllib.parse import parse_qs, urlparse

from cryptography.fernet import Fernet
from django.test import Client, TestCase
from google.auth.exceptions import RefreshError
from google.oauth2.credentials import Credentials

from googlesheet.models import SheetConfig, SheetRow, SheetTable

from . import drive
from .models import GoogleAccount
from .tests import CLAIMS, ENV as LOGIN_ENV, fake_fetch_token, verified
from .views import SESSION_KEY

KEY = Fernet.generate_key().decode()
ENV = {
    **LOGIN_ENV,
    "GOOGLE_PICKER_API_KEY": "cle-api-picker",
    "GOOGLE_CLOUD_PROJECT_NUMBER": "123456789012",
    "FIELD_ENCRYPTION_KEY": KEY,
    # .env du site : une feuille, qu'aucun compte ne doit recevoir
    "GOOGLE_SHEET_ID": "id-feuille-du-site",
    "SHEET_SYNC_TABS": "portfolio",
}
DRIVE = "https://www.googleapis.com/auth/drive.file"
REFRESH = "jeton-de-rafraichissement-secret"


def drive_tokens(scope=None, refresh_token=REFRESH):
    """Échange du code simulé pour l'autorisation du mode 3."""

    def fetch_token(self, **kwargs):
        self.oauth2session.token = {
            "access_token": "acces",
            "token_type": "Bearer",
            "id_token": "jeton-id",
            "scope": scope or f"openid https://www.googleapis.com/auth/userinfo.email {DRIVE}",
            **({"refresh_token": refresh_token} if refresh_token else {}),
        }
        return self.oauth2session.token

    return mock.patch("google_auth_oauthlib.flow.Flow.fetch_token", autospec=True, side_effect=fetch_token)


def refreshed(token="acces-court"):
    def refresh(self, request):
        self.token = token
        self.expiry = None

    return mock.patch.object(Credentials, "refresh", autospec=True, side_effect=refresh)


def google_client(error=None, tabs=("portfolio",)):
    """Client gspread simulé : la feuille s'ouvre avec ces onglets, ou `error` est levée à l'ouverture."""
    worksheets = []
    for title in tabs:
        worksheet = mock.Mock()
        worksheet.title = title
        worksheets.append(worksheet)
    spreadsheet = mock.Mock()
    spreadsheet.worksheets.return_value = worksheets
    client = mock.Mock()
    if error is not None:
        client.open_by_key.side_effect = error
    else:
        client.open_by_key.return_value = spreadsheet
    return client


@contextmanager
def opened_with(client):
    """Lecture avec le compte Google : jeton rafraîchi, puis le client gspread donné."""
    with refreshed(), mock.patch("googlesheet.services.gspread.authorize", return_value=client) as authorize:
        yield authorize


def forbidden(text):
    """403 de Google tel que gspread le lève : PermissionError, avec l'APIError d'origine en cause."""
    error = PermissionError()
    error.__cause__ = Exception(text)
    return error


class AccountBase(TestCase):
    def setUp(self):
        # Réglages Google et .env du site pour chaque test (un décorateur de classe ne vaut pas pour les sous-classes)
        patcher = mock.patch.dict("os.environ", ENV, clear=False)
        patcher.start()
        self.addCleanup(patcher.stop)

    def sign_in(self, claims=CLAIMS):
        client = Client(enforce_csrf_checks=True)
        client.get("/api/auth/google/start/")
        state = client.session[SESSION_KEY]["state"]
        with fake_fetch_token(), verified(claims):
            client.get("/api/auth/google/callback/", {"state": state, "code": "c"})
        client.get("/api/auth/me/")
        client.csrf = client.cookies["csrftoken"].value
        return client

    def authorize(self, client, claims=CLAIMS, scope=None, refresh_token=REFRESH):
        response = client.get("/api/auth/google/drive/start/", {"next": "/sheet"})
        state = client.session[SESSION_KEY]["state"]
        with drive_tokens(scope, refresh_token), verified(claims):
            return response, client.get("/api/auth/google/callback/", {"state": state, "code": "c"})

    def put(self, client, url, data):
        return client.put(url, json.dumps(data), content_type="application/json", HTTP_X_CSRFTOKEN=getattr(client, "csrf", ""))

    def post(self, client, url):
        return client.post(url, HTTP_X_CSRFTOKEN=getattr(client, "csrf", ""))


class DriveAuthorizationTests(AccountBase):
    def test_start_asks_google_for_drive_file_offline(self):
        alice = self.sign_in()
        response = alice.get("/api/auth/google/drive/start/", {"next": "/sheet"})
        query = parse_qs(urlparse(response["Location"]).query)
        self.assertEqual(urlparse(response["Location"]).netloc, "accounts.google.com")
        self.assertIn(DRIVE, query["scope"][0])
        self.assertEqual(query["access_type"], ["offline"])
        self.assertEqual(query["prompt"], ["consent"])
        self.assertEqual(query["include_granted_scopes"], ["true"])
        self.assertEqual(query["login_hint"], ["alice@gmail.com"])
        self.assertEqual(query["code_challenge_method"], ["S256"])

    def test_start_requires_sign_in(self):
        response = self.client.get("/api/auth/google/drive/start/", {"next": "/sheet"})
        self.assertEqual(response["Location"], "/newpage?next=/sheet")

    def test_return_keeps_the_pick_request(self):
        """« Choisir ma feuille » sans accès : retour avec ?pick=1, le site ouvre alors le sélecteur tout seul."""
        alice = self.sign_in()
        alice.get("/api/auth/google/drive/start/", {"next": "/googlesheet?mode=google&pick=1"})
        state = alice.session[SESSION_KEY]["state"]
        with drive_tokens(None, REFRESH), verified(CLAIMS):
            response = alice.get("/api/auth/google/callback/", {"state": state, "code": "c"})
        self.assertEqual(response["Location"], "/googlesheet?mode=google&pick=1&google=connected")

    def test_refresh_token_is_encrypted_and_never_sent(self):
        alice = self.sign_in()
        _, response = self.authorize(alice)
        self.assertEqual(response["Location"], "/sheet?google=connected")
        account = GoogleAccount.objects.get()
        self.assertTrue(account.drive_refresh_token)
        self.assertNotIn(REFRESH, account.drive_refresh_token)
        self.assertEqual(Fernet(KEY.encode()).decrypt(account.drive_refresh_token.encode()).decode(), REFRESH)
        for url in ("/api/auth/me/", "/api/profile/", "/api/sheet-config/"):
            self.assertNotIn(REFRESH, alice.get(url).content.decode(), url)
            self.assertNotIn(account.drive_refresh_token, alice.get(url).content.decode(), url)
        self.assertTrue(alice.get("/api/sheet-config/").json()["google"]["authorized"])

    def test_other_google_account_is_refused(self):
        alice = self.sign_in()
        _, response = self.authorize(alice, claims={**CLAIMS, "sub": "autre-compte"})
        self.assertEqual(response["Location"], "/sheet?google_error=google_account_mismatch")
        self.assertFalse(GoogleAccount.objects.get().drive_refresh_token)

    def test_unticked_drive_permission(self):
        """Case décochée : erreur, et l'accès donné à Overfolio est retiré chez Google pour que la case revienne."""
        alice = self.sign_in()
        with mock.patch("accounts.drive.requests.post") as post:
            _, response = self.authorize(alice, scope="openid https://www.googleapis.com/auth/userinfo.email")
        self.assertEqual(response["Location"], "/sheet?google_error=google_drive_denied")
        self.assertFalse(GoogleAccount.objects.get().drive_refresh_token)
        post.assert_called_once_with(drive.REVOKE_URI, data={"token": REFRESH}, timeout=10)
        self.assertEqual(alice.get("/api/auth/me/").json()["authenticated"], True)  # toujours connecté sur Overfolio

    def test_unticked_drive_permission_when_google_does_not_answer(self):
        alice = self.sign_in()
        with mock.patch("accounts.drive.requests.post", side_effect=OSError("injoignable")):
            _, response = self.authorize(alice, scope="openid https://www.googleapis.com/auth/userinfo.email")
        self.assertEqual(response["Location"], "/sheet?google_error=google_drive_denied")

    def test_missing_refresh_token(self):
        alice = self.sign_in()
        _, response = self.authorize(alice, refresh_token=None)
        self.assertEqual(response["Location"], "/sheet?google_error=google_token_failed")

    def test_drive_state_from_another_session_is_refused(self):
        alice = self.sign_in()
        alice.get("/api/auth/google/drive/start/", {"next": "/sheet"})
        state = alice.session[SESSION_KEY]["state"]
        bob = self.sign_in({**CLAIMS, "sub": "bob", "email": "bob@gmail.com"})
        with drive_tokens(), verified(CLAIMS):
            response = bob.get("/api/auth/google/callback/", {"state": state, "code": "c"})
        self.assertIn("error=google_state_invalid", response["Location"])
        self.assertFalse(GoogleAccount.objects.filter(drive_refresh_token__gt="").exists())

    def test_picker_token(self):
        alice = self.sign_in()
        self.assertEqual(alice.get("/api/auth/google/picker-token/").json()["code"], "google_not_authorized")
        self.authorize(alice)
        with refreshed("acces-court"):
            response = alice.get("/api/auth/google/picker-token/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Cache-Control"], "no-store")
        body = response.json()
        self.assertEqual(body["access_token"], "acces-court")
        self.assertEqual(body["api_key"], "cle-api-picker")
        self.assertEqual(body["app_id"], "123456789012")
        self.assertNotIn(REFRESH, response.content.decode())

    def test_picker_token_requires_sign_in(self):
        response = self.client.get("/api/auth/google/picker-token/")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["code"], "login_required")

    def chosen_sheet(self):
        user = GoogleAccount.objects.get().user
        return SheetConfig.objects.create(user=user, method="google", sheet_id="id-choisi", doc_name="Mon patrimoine", sync_tabs="portfolio")

    def assert_sheet_dropped(self):
        row = SheetConfig.objects.get()
        self.assertEqual((row.sheet_id, row.doc_name, row.sync_tabs), ("", "", "portfolio"))  # onglets gardés

    def test_revoked_access_is_forgotten(self):
        alice = self.sign_in()
        self.authorize(alice)
        self.chosen_sheet()
        with mock.patch.object(Credentials, "refresh", side_effect=RefreshError("invalid_grant: Token has been expired or revoked.", {"error": "invalid_grant"})):
            response = alice.get("/api/auth/google/picker-token/")
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "google_access_revoked")
        self.assertFalse(GoogleAccount.objects.get().drive_refresh_token)
        self.assert_sheet_dropped()  # Google a oublié la feuille choisie avec l'accès

    def test_temporary_google_error_keeps_access(self):
        alice = self.sign_in()
        self.authorize(alice)
        error = RefreshError("temporarily_unavailable", {"error": "temporarily_unavailable"}, retryable=True)
        with mock.patch.object(Credentials, "refresh", side_effect=error):
            response = alice.get("/api/auth/google/picker-token/")
        self.assertEqual((response.status_code, response.json()["code"]), (502, "google_unreachable"))
        self.assertTrue(GoogleAccount.objects.get().drive_refresh_token)

    def test_changed_encryption_key_asks_to_authorize_again(self):
        alice = self.sign_in()
        self.authorize(alice)
        self.chosen_sheet()
        with mock.patch.dict("os.environ", {"FIELD_ENCRYPTION_KEY": Fernet.generate_key().decode()}):
            response = alice.get("/api/auth/google/picker-token/")
            self.assertEqual((response.status_code, response.json()["code"]), (409, "google_not_authorized"))
            self.assertFalse(alice.get("/api/sheet-config/").json()["google"]["authorized"])
        self.assertEqual(SheetConfig.objects.get().sheet_id, "id-choisi")  # accès gardé chez Google : feuille gardée

    def test_refusal_at_google_returns_to_sheet_page(self):
        alice = self.sign_in()
        alice.get("/api/auth/google/drive/start/", {"next": "/sheet"})
        state = alice.session[SESSION_KEY]["state"]
        response = alice.get("/api/auth/google/callback/", {"state": state, "error": "access_denied"})
        self.assertEqual(response["Location"], "/sheet?google_error=google_denied")
        self.assertTrue(alice.get("/api/auth/me/").json()["authenticated"])  # toujours connecté

    def test_admin_hides_encrypted_token(self):
        from django.contrib import admin

        model_admin = admin.site._registry[GoogleAccount]
        self.assertIn("drive_refresh_token", model_admin.exclude)

    def test_revoke(self):
        alice = self.sign_in()
        self.authorize(alice)
        self.chosen_sheet()
        self.assertEqual(alice.post("/api/auth/google/drive/revoke/").status_code, 403)  # CSRF exigé
        with mock.patch("accounts.drive.requests.post") as post:
            response = self.post(alice, "/api/auth/google/drive/revoke/")
        self.assertEqual(response.json(), {"authorized": False})
        self.assertEqual(post.call_args.kwargs["data"], {"token": REFRESH})
        self.assertFalse(GoogleAccount.objects.get().drive_refresh_token)
        self.assert_sheet_dropped()

    def test_not_configured_without_picker_or_valid_key(self):
        alice = self.sign_in()
        for missing in ({"GOOGLE_PICKER_API_KEY": ""}, {"FIELD_ENCRYPTION_KEY": "pas-une-cle"}):
            with mock.patch.dict("os.environ", missing):
                self.assertFalse(alice.get("/api/sheet-config/").json()["google"]["available"])
                response = alice.get("/api/auth/google/drive/start/", {"next": "/sheet"})
                self.assertEqual(response["Location"], "/sheet?google_error=google_drive_not_configured")


class GoogleModeConfigTests(AccountBase):
    def test_google_mode_requires_account_and_authorization(self):
        visitor = Client(enforce_csrf_checks=True)
        response = self.put(visitor, "/api/sheet-config/", {"method": "google", "sheet_id": "id-choisi", "doc_name": "Mon patrimoine"})
        self.assertEqual((response.status_code, response.json()["code"]), (401, "login_required"))
        alice = self.sign_in()
        response = self.put(alice, "/api/sheet-config/", {"method": "google", "sheet_id": "id-choisi"})
        self.assertEqual(response.json()["field_codes"], {"method": "google_not_authorized"})

    def test_google_mode_reads_chosen_sheet_with_user_account(self):
        alice = self.sign_in()
        self.authorize(alice)
        with opened_with(google_client()):  # feuille lisible juste après le sélecteur : enregistrée
            response = self.put(alice, "/api/sheet-config/", {"method": "google", "sheet_id": "id-choisi", "doc_name": "Mon patrimoine"})
        self.assertEqual(response.status_code, 200, response.content)
        body = response.json()
        self.assertEqual((body["mode"], body["method"], body["values"]["sheet_id"]), ("google", "google", "id-choisi"))
        self.assertEqual(set(body["values"]), {"sheet_id", "doc_name", "sync_tabs"})
        self.assertEqual(body["values"]["doc_name"], "Mon patrimoine")

        worksheet = mock.Mock()
        worksheet.title = "portfolio"
        spreadsheet = mock.Mock()
        spreadsheet.worksheets.return_value = [worksheet]
        client = mock.Mock()
        client.open_by_key.return_value = spreadsheet
        with refreshed(), mock.patch("googlesheet.services.gspread.authorize", return_value=client) as authorize:
            tabs = alice.get("/api/sheet-config/tabs/").json()
        self.assertEqual(tabs["tabs"], ["portfolio"])
        self.assertEqual(tabs["mode"], "google")
        client.open_by_key.assert_called_once_with("id-choisi")
        self.assertEqual(authorize.call_args.args[0].refresh_token, REFRESH)

    def test_google_mode_without_access_any_more(self):
        alice = self.sign_in()
        self.authorize(alice)
        with opened_with(google_client()):
            self.put(alice, "/api/sheet-config/", {"method": "google", "sheet_id": "id-choisi"})
        with mock.patch("accounts.drive.requests.post"):
            self.post(alice, "/api/auth/google/drive/revoke/")
        # Accès retiré : Google a oublié la feuille choisie, la page demande d'en choisir une (409, pas une panne)
        response = alice.get("/api/sheet-config/tabs/")
        self.assertEqual((response.status_code, response.json()["code"]), (409, "no_access_configured"))
        self.assertEqual(alice.get("/api/sheet-config/").json()["mode"], "none")

    def test_sheet_no_longer_covered_is_forgotten(self):
        """Accès accordé de nouveau après un retrait fait dans le compte Google : l'ancienne feuille n'est plus lisible."""
        import gspread

        alice = self.sign_in()
        self.authorize(alice)
        with opened_with(google_client()):
            self.put(alice, "/api/sheet-config/", {"method": "google", "sheet_id": "id-choisi", "doc_name": "Mon patrimoine", "sync_tabs": "portfolio"})
        with opened_with(google_client(gspread.exceptions.SpreadsheetNotFound)):
            response = alice.get("/api/sheet-config/tabs/")
        self.assertEqual((response.status_code, response.json()["code"]), (404, "google_sheet_not_found"))
        view = alice.get("/api/sheet-config/").json()
        self.assertEqual((view["mode"], view["method"], view["values"]["doc_name"]), ("none", "google", ""))
        self.assertEqual(view["values"]["sync_tabs"], "portfolio")  # onglets gardés
        self.assertTrue(view["google"]["authorized"])  # l'accès reste : il suffit de rechoisir la feuille

    def test_forbidden_sheet_is_forgotten_too(self):
        """403 (feuille pas couverte par l'accès) : comme un 404, et plus une erreur 500."""
        alice = self.sign_in()
        self.authorize(alice)
        with opened_with(google_client()):
            self.put(alice, "/api/sheet-config/", {"method": "google", "sheet_id": "id-choisi", "doc_name": "Mon patrimoine"})
        with opened_with(google_client(forbidden("The caller does not have permission"))):
            response = alice.get("/api/sheet-config/tabs/")
        self.assertEqual((response.status_code, response.json()["code"]), (404, "google_sheet_not_found"))
        self.assertEqual(alice.get("/api/sheet-config/").json()["mode"], "none")

    def test_sheets_api_disabled_is_said_and_keeps_the_sheet(self):
        alice = self.sign_in()
        self.authorize(alice)
        with opened_with(google_client()):
            self.put(alice, "/api/sheet-config/", {"method": "google", "sheet_id": "id-choisi", "doc_name": "Mon patrimoine"})
        disabled = forbidden("Google Sheets API has not been used in project 123 before or it is disabled. SERVICE_DISABLED")
        with opened_with(google_client(disabled)):
            response = alice.get("/api/sheet-config/tabs/")
        self.assertEqual((response.status_code, response.json()["code"]), (503, "google_sheets_api_disabled"))
        self.assertEqual(alice.get("/api/sheet-config/").json()["values"]["sheet_id"], "id-choisi")  # réglage du serveur

    def test_unreadable_pick_is_refused_and_the_previous_sheet_kept(self):
        """Feuille choisie mais pas accordée par le sélecteur (mauvais appId) : refusée tout de suite, rien d'écrit."""
        import gspread

        alice = self.sign_in()
        self.authorize(alice)
        with opened_with(google_client()):
            self.put(alice, "/api/sheet-config/", {"method": "google", "sheet_id": "id-ancien", "doc_name": "Ancienne"})
        client = google_client(gspread.exceptions.SpreadsheetNotFound)
        with opened_with(client), mock.patch("googlesheet.services.time.sleep") as sleep:
            response = self.put(alice, "/api/sheet-config/", {"method": "google", "sheet_id": "id-nouveau", "doc_name": "Nouvelle"})
        self.assertEqual((response.status_code, response.json()["code"]), (409, "google_sheet_not_granted"))
        self.assertEqual(client.open_by_key.call_count, 2)  # un second essai, après une courte attente
        sleep.assert_called_once()
        values = alice.get("/api/sheet-config/").json()["values"]
        self.assertEqual((values["sheet_id"], values["doc_name"]), ("id-ancien", "Ancienne"))

    def test_pick_is_saved_when_google_does_not_answer(self):
        import requests

        alice = self.sign_in()
        self.authorize(alice)
        with opened_with(google_client(requests.ConnectionError("injoignable"))):
            response = self.put(alice, "/api/sheet-config/", {"method": "google", "sheet_id": "id-choisi", "doc_name": "Mon patrimoine"})
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(response.json()["mode"], "google")

    def test_pick_readable_on_the_second_try_is_saved(self):
        import gspread

        alice = self.sign_in()
        self.authorize(alice)
        client = google_client()
        client.open_by_key.side_effect = [gspread.exceptions.SpreadsheetNotFound, client.open_by_key.return_value]
        with opened_with(client), mock.patch("googlesheet.services.time.sleep"):
            response = self.put(alice, "/api/sheet-config/", {"method": "google", "sheet_id": "id-choisi", "doc_name": "Mon patrimoine"})
        self.assertEqual(response.status_code, 200, response.content)

    def test_picker_app_id_comes_from_the_oauth_client(self):
        """L'identifiant du client OAuth commence par le numéro de son projet : c'est lui que reçoit le sélecteur."""
        from django.core.checks import run_checks

        alice = self.sign_in()
        self.authorize(alice)
        client_id = {"GOOGLE_OAUTH_CLIENT_ID": "987654321098-abc.apps.googleusercontent.com"}
        with mock.patch.dict("os.environ", client_id), refreshed():
            self.assertEqual(alice.get("/api/auth/google/picker-token/").json()["app_id"], "987654321098")
            ids = [message.id for message in run_checks()]
        self.assertIn("overfolio.W005", ids)  # GOOGLE_CLOUD_PROJECT_NUMBER (123456789012) : un autre projet
        with mock.patch.dict("os.environ", {**client_id, "GOOGLE_CLOUD_PROJECT_NUMBER": "987654321098"}):
            self.assertNotIn("overfolio.W005", [message.id for message in run_checks()])
        with mock.patch.dict("os.environ", {**client_id, "GOOGLE_CLOUD_PROJECT_NUMBER": "projet-id"}):
            self.assertTrue(alice.get("/api/sheet-config/").json()["google"]["available"])  # numéro pris du client

    def test_project_id_instead_of_number_disables_the_drive_mode(self):
        from django.core.checks import run_checks

        alice = self.sign_in()
        with mock.patch.dict("os.environ", {"GOOGLE_CLOUD_PROJECT_NUMBER": "overfolio-123456"}):
            self.assertFalse(alice.get("/api/sheet-config/").json()["google"]["available"])
            self.assertIn("overfolio.W004", [message.id for message in run_checks()])
        self.assertNotIn("overfolio.W004", [message.id for message in run_checks()])


class ExpiredSessionTests(AccountBase):
    """Session expirée (ou fermée dans un autre onglet) : rien n'est écrit, pour personne."""

    def test_expired_session_writes_nothing(self):
        alice = self.sign_in()
        self.post(alice, "/api/auth/logout/")
        payload = {"sheet_id": "feuille-privee-alice", "sync_tabs": "portfolio"}
        for url, data in (("/api/sheet-config/", payload), ("/api/sheet-config/tabs/", {"sync_tabs": "portfolio"})):
            response = self.put(alice, url, data)
            self.assertEqual((response.status_code, response.json()["code"]), (401, "login_required"), url)
        self.assertEqual(alice.post("/api/data/sync/").status_code, 401)
        self.assertEqual(alice.delete("/api/sheet-config/").status_code, 401)
        self.assertFalse(SheetConfig.objects.exists())


class PerAccountSheetTests(AccountBase):
    def test_account_never_inherits_the_env(self):
        alice = self.sign_in()
        view = alice.get("/api/sheet-config/").json()
        self.assertEqual((view["source"], view["mode"], view["values"]["sheet_id"]), ("none", "none", ""))
        self.assertNotIn("env", view)  # GOOGLE_SHEET_ID du .env : plus lu du tout

    def test_configs_are_isolated(self):
        alice = self.sign_in()
        bob = self.sign_in({**CLAIMS, "sub": "bob", "email": "bob@gmail.com"})
        self.assertEqual(self.put(alice, "/api/sheet-config/", {"sheet_id": "id-alice"}).status_code, 200)
        self.assertEqual(alice.get("/api/sheet-config/").json()["values"]["sheet_id"], "id-alice")
        self.assertEqual(bob.get("/api/sheet-config/").json()["values"]["sheet_id"], "")
        self.assertFalse(SheetConfig.objects.filter(user__isnull=True).exists())  # aucune ligne sans compte
        alice.delete("/api/sheet-config/", HTTP_X_CSRFTOKEN=alice.csrf)
        self.assertEqual(alice.get("/api/sheet-config/").json()["source"], "none")

    def test_old_site_row_is_ignored(self):
        """Ligne sans compte d'une ancienne installation (delete_site_data la supprime) : aucun compte ne la voit."""
        SheetConfig.objects.create(user=None, sheet_id="id-ancien-site", sync_tabs="portfolio")
        alice = self.sign_in()
        self.assertEqual(alice.get("/api/sheet-config/").json()["values"]["sheet_id"], "")
        self.assertEqual(self.put(alice, "/api/sheet-config/tabs/", {"sync_tabs": "portfolio, budget"}).status_code, 200)
        self.assertEqual(SheetConfig.objects.get(user=None).sync_tabs, "portfolio")

    def make_table(self, owner, name, rows):
        table = SheetTable.objects.create(user=owner, name=name, columns=["Asset"], row_count=len(rows), source="x")
        for i, row in enumerate(rows):
            SheetRow.objects.create(table=table, position=i, data=row)

    def test_data_is_isolated(self):
        alice = self.sign_in()
        bob = self.sign_in({**CLAIMS, "sub": "bob", "email": "bob@gmail.com"})
        alice_user = GoogleAccount.objects.get(sub=CLAIMS["sub"]).user
        self.make_table(None, "portfolio", [{"Asset": "site"}])
        self.make_table(alice_user, "portfolio", [{"Asset": "alice"}])

        self.assertEqual(Client().get("/api/data/portfolio/").status_code, 401)  # sans session : rien
        self.assertEqual(alice.get("/api/data/portfolio/").json()["rows"], [{"Asset": "alice"}])
        self.assertEqual(bob.get("/api/data/").json(), [])
        self.assertEqual(bob.get("/api/data/portfolio/").status_code, 404)

    def test_sync_writes_only_own_tables(self):
        alice = self.sign_in()
        alice_user = GoogleAccount.objects.get(sub=CLAIMS["sub"]).user
        self.make_table(None, "portfolio", [{"Asset": "site"}])
        self.make_table(None, "ancien", [{"Asset": "site"}])
        self.put(alice, "/api/sheet-config/", {"sheet_id": "id-alice", "sync_tabs": "portfolio"})
        self.put(alice, "/api/sheet-config/tabs/", {"sync_tabs": "portfolio"})

        values = [["Asset", "Assets Master Currency"], ["crypto", 10]]
        with mock.patch("googlesheet.sync.open_spreadsheet", return_value=object()) as opened, \
                mock.patch("googlesheet.sync.read_worksheet_values", return_value=values):
            response = self.post(alice, "/api/data/sync/")
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(opened.call_args.args[0].owner, alice_user)
        self.assertEqual(opened.call_args.args[0].sheet_id, "id-alice")
        self.assertEqual(alice.get("/api/data/portfolio/").json()["rows"], [{"Asset": "crypto", "Assets Master Currency": 10}])
        # Les tables sans compte (ancienne installation) ne sont ni écrasées ni retirées
        self.assertEqual(sorted(SheetTable.objects.filter(user=None).values_list("name", flat=True)), ["ancien", "portfolio"])
