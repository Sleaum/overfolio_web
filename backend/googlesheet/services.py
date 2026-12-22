import datetime
import io
import logging
import re
import time
import zipfile
from contextlib import contextmanager
from itertools import zip_longest
from typing import Any, List, Optional, Tuple

import gspread
import requests
from requests.exceptions import RequestException

from fx.rates import ISO_CODES

from .schema import ASSETS, PERCENT_COLUMNS, normalize_name, to_date

logger = logging.getLogger(__name__)

_NUMBER_RE = re.compile(r"^-?(0|[1-9]\d*)(\.\d+)?$")

LOADING = "Loading..."  # case d'une formule pas encore calculée, telle que l'API la renvoie


class SheetError(Exception):
    """
    Erreur lisible par l'utilisateur, avec le code HTTP à renvoyer.
    `code` et `params` permettent au site de l'afficher dans la langue choisie (voir core/errors.py).
    """
    status = 500

    def __init__(self, message, code="sheet_error", **params):
        super().__init__(message)
        self.code = code
        self.params = params


class SheetConfigError(SheetError):
    status = 500


class NoAccessConfigured(SheetConfigError):
    """Aucune feuille choisie (compte neuf, ou feuille oubliée avec l'accès Google retiré) : à faire, pas une panne."""

    status = 409


class SheetNotFound(SheetError):
    status = 404


class SheetAPIError(SheetError):
    status = 502


@contextmanager
def google_errors():
    """
    Traduit les erreurs de l'API Google (gspread) et du réseau (requests) en SheetAPIError (502) :
    google_api_error ou google_unreachable, avec le texte de l'erreur dans `detail`.

    Le log ne garde que le type de l'erreur et son code HTTP : le texte de Google peut nommer le document ou le
    compte de la personne. Il reste dans la réponse à la page, jamais dans les logs du serveur.
    """
    try:
        yield
    except gspread.exceptions.APIError as exc:
        logger.warning("Erreur API Google Sheets : %s (HTTP %s)", exc.__class__.__name__, getattr(exc, "code", "?"))
        raise SheetAPIError(f"Erreur de l'API Google Sheets : {exc}", "google_api_error", detail=str(exc))
    except RequestException as exc:
        logger.warning("Google Sheets injoignable : %s", exc.__class__.__name__)
        raise SheetAPIError(f"Google Sheets est injoignable : {exc}", "google_unreachable", detail=str(exc))


def _convert(value: Any) -> Any:
    """'12' -> 12, '12.5' -> 12.5. Le reste reste du texte (dates, '007', '1,5 €')."""
    if isinstance(value, str):
        value = value.strip()
        if _NUMBER_RE.match(value):
            return float(value) if "." in value else int(value)
    return value


def _is_number(value: Any) -> bool:
    if isinstance(value, bool):
        return False
    if isinstance(value, (int, float)):
        return True
    return bool(_NUMBER_RE.match(str(value).strip()))


def detect_header_index(values: List[List[Any]], max_scan: int = 10) -> int:
    """
    Repère la ligne d'en-tête : la première des 10 premières lignes qui contient au moins
    3 cellules remplies, toutes textuelles. Une ligne de synthèse placée au-dessus de
    l'en-tête (avec des totaux ou des dates) est ainsi ignorée. Repli : première ligne.
    """
    for index, row in enumerate(values[:max_scan]):
        cells = [cell for cell in row if str(cell).strip()]
        if len(cells) >= 3 and not any(_is_number(cell) for cell in cells):
            return index
    return 0


def parse_values(
    values: List[List[Any]], header_row: Optional[int] = None
) -> Tuple[int, List[str], List[dict]]:
    """
    Transforme la grille brute d'une feuille (liste de listes) en lignes (dictionnaires).

    header_row : numéro (à partir de 1) de la ligne d'en-tête ; détecté automatiquement si absent.

    Renvoie (numéro de la ligne d'en-tête, noms des colonnes dans l'ordre, lignes).

    Contrairement à worksheet.get_all_records(), cette version ne plante pas quand
    l'en-tête contient des colonnes vides ou des doublons, ignore les lignes vides
    et tolère les lignes plus courtes que l'en-tête.
    """
    if not values:
        return (header_row or 1), [], []

    header_index = (header_row - 1) if header_row else detect_header_index(values)
    if header_index >= len(values):
        return header_index + 1, [], []

    columns = []  # (index dans la ligne, nom de colonne)
    seen: dict = {}
    for index, header in enumerate(values[header_index]):
        name = str(header).strip()
        if not name:
            continue
        seen[name] = seen.get(name, 0) + 1
        if seen[name] > 1:
            name = f"{name} ({seen[name]})"
        columns.append((index, name))

    rows = []
    for raw in values[header_index + 1:]:
        if not any(str(cell).strip() for cell in raw):
            continue
        rows.append(
            {
                name: _convert(raw[index]) if index < len(raw) else ""
                for index, name in columns
            }
        )
    return header_index + 1, [name for _, name in columns], rows


def detect_currency(values: List[list], header_row: int, columns: List[str]) -> str:
    """
    Devise des montants, écrite au-dessus de la ligne d'en-tête (case M1 de portfolio) : code ISO connu le plus
    proche de la colonne « Assets Master Currency ». EUR si rien n'est trouvé.
    """
    above = values[: max(0, header_row - 1)]
    header = values[header_row - 1] if 0 < header_row <= len(values) else []
    target = next((i for i, cell in enumerate(header) if normalize_name(cell) == normalize_name(ASSETS)), None)
    found = []
    for row in above:
        for index, cell in enumerate(row):
            code = str(cell or "").strip().upper()
            if code in ISO_CODES:
                found.append((abs(index - target) if target is not None else index, code))
    return min(found)[1] if found else "EUR"


def _read_values(worksheet) -> List[List[Any]]:
    """
    Valeurs brutes (nombres réels, indépendants de la langue de la feuille : pas de
    "1 234,50" ni de symbole monétaire), avec les dates en texte « AAAA-MM-JJ », comme par lien public.

    Une date affichée « 7/1/2026 » ne dit pas si le mois ou le jour vient en premier : l'onglet est donc lu deux fois,
    avec les dates telles qu'affichées puis en numéros de série. Une cellule en texte d'un côté et en numéro de l'autre
    est une date, écrite d'après son numéro. Avec une colonne de taux ou de frais, une troisième lecture dit quelles
    cellules sont au format pourcentage (_with_percents).
    """
    try:
        values = worksheet.get_all_values(
            value_render_option="UNFORMATTED_VALUE", date_time_render_option="FORMATTED_STRING"
        )
        serials = worksheet.get_all_values(
            value_render_option="UNFORMATTED_VALUE", date_time_render_option="SERIAL_NUMBER"
        )
    except TypeError:  # très ancienne version de gspread
        return worksheet.get_all_values()
    values = [
        [_dated_cell(cell, other[index] if index < len(other) else None) for index, cell in enumerate(row)]
        for row, other in zip_longest(values, serials[: len(values)], fillvalue=[])
    ]
    columns = _percent_columns(values)
    if not columns:
        return values
    shown = worksheet.get_all_values(value_render_option="FORMATTED_VALUE")
    return _with_percents(
        values,
        columns,
        lambda row, column: row < len(shown) and column < len(shown[row]) and "%" in str(shown[row][column]),
    )


def _percent_columns(values: List[List[Any]], max_scan: int = 10) -> List[int]:
    """Colonnes de taux et de frais (schema.PERCENT_COLUMNS), d'après leur en-tête dans les premières lignes."""
    names = {normalize_name(name) for column in PERCENT_COLUMNS for name in column.names}
    return sorted(
        {index for row in values[:max_scan] for index, cell in enumerate(row) if isinstance(cell, str) and normalize_name(cell) in names}
    )


def _with_percents(values: List[List[Any]], columns: List[int], is_percent) -> List[List[Any]]:
    """
    Taux et frais dans leur unité : une cellule au format pourcentage arrive en fraction (0,012 pour 1,2 %), un nombre
    simple est déjà en %. La première est écrite « 1.2% », que schema.to_number lit 1,2 : plus rien à deviner.
    """
    for row, cells in enumerate(values):
        for column in columns:
            value = cells[column] if column < len(cells) else None
            if isinstance(value, (int, float)) and not isinstance(value, bool) and is_percent(row, column):
                cells[column] = f"{value * 100:.10g}%"
    return values


def _dated_cell(shown: Any, serial: Any) -> Any:
    """Cellule affichée `shown`, et la même lue en numéro de série : la date « AAAA-MM-JJ » si c'en est une."""
    if not isinstance(shown, str) or isinstance(serial, bool) or not isinstance(serial, (int, float)):
        return shown
    if not shown.strip() or shown.startswith("#") or shown == LOADING:  # formule en erreur ou en calcul : pas une date
        return shown
    day = to_date(serial)  # None pour une heure ou une durée : laissée telle qu'affichée
    return day.isoformat() if day else shown


# ---------- Lecture par lien public (solution 1 : feuille partagée « Tous les utilisateurs disposant du lien ») ----------

PUBLIC_EXPORT_URL = "https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=xlsx"
PUBLIC_EXPORT_TIMEOUT = 30  # secondes
PUBLIC_EXPORT_MAX_BYTES = 30 * 1024 * 1024


def _public_cell(value: Any) -> Any:
    """
    Cellule du fichier Excel -> même forme que l'API (lecture par l'API, mode compte Google) :
    nombres en nombres (entiers sans « .0 »), dates en texte « AAAA-MM-JJ », cellule vide -> "".
    """
    if value is None:
        return ""
    if isinstance(value, datetime.datetime):
        if value.time() == datetime.time(0, 0):
            return value.date().isoformat()
        return value.strftime("%Y-%m-%d %H:%M")
    if isinstance(value, (datetime.date, datetime.time)):
        return value.isoformat()
    if isinstance(value, float) and value.is_integer():
        return int(value)
    return value


class WorkbookSpreadsheet:
    """
    Document lu dans un fichier Excel (.xlsx) : tous les onglets, valeurs calculées (celles enregistrées dans le
    fichier). Mêmes méthodes utiles que le document gspread : title, worksheet_titles().
    Sert au lien public (export de Google, PublicSpreadsheet) et au fichier importé depuis l'ordinateur (mode 3).
    """

    def __init__(self, content: bytes, title: str = ""):
        import openpyxl  # import différé : seulement pour ces modes

        self._book = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        self.title = title

    def worksheet_titles(self) -> List[str]:
        return list(self._book.sheetnames)

    def values(self, sheet_name: Optional[str] = None) -> List[List[Any]]:
        names = self._book.sheetnames
        if not names:
            raise SheetNotFound("Le document ne contient aucun onglet.", "no_tabs")
        if sheet_name and sheet_name not in names:
            raise SheetNotFound(f"Onglet '{sheet_name}' introuvable.", "tab_not_found", tab=sheet_name)
        sheet = self._book[sheet_name or names[0]]
        values = [[_public_cell(cell) for cell in row] for row in sheet.iter_rows(values_only=True)]
        columns = _percent_columns(values)
        if not columns:
            return values
        percents = {
            (row, column)
            for row, cells in enumerate(sheet.iter_rows())
            for column in columns
            if column < len(cells) and "%" in str(getattr(cells[column], "number_format", None) or "")
        }
        return _with_percents(values, columns, lambda row, column: (row, column) in percents)


class PublicSpreadsheet(WorkbookSpreadsheet):
    """
    Document lu sans identifiants : Google exporte toute la feuille partagée par lien en un fichier Excel
    (tous les onglets, valeurs calculées).
    """

    def __init__(self, sheet_id: str, content: bytes):
        super().__init__(content)
        self.sheet_id = sheet_id


def open_public_spreadsheet(sheet_id: str) -> PublicSpreadsheet:
    """Télécharge la feuille partagée par lien. Erreur claire si elle n'est pas publique."""
    url = PUBLIC_EXPORT_URL.format(sheet_id=sheet_id)
    with google_errors():
        response = requests.get(url, timeout=PUBLIC_EXPORT_TIMEOUT, stream=True)
        content = response.raw.read(PUBLIC_EXPORT_MAX_BYTES + 1, decode_content=True)
    if len(content) > PUBLIC_EXPORT_MAX_BYTES:
        raise SheetAPIError("Feuille trop volumineuse pour être téléchargée.", "public_export_too_big")
    # Un fichier Excel est une archive zip (« PK ») ; sinon Google a renvoyé une page de connexion ou d'erreur
    if response.status_code == 404:
        raise SheetNotFound("Feuille introuvable : vérifie le lien du document.", "public_sheet_not_found")
    if response.status_code != 200 or not content.startswith(b"PK"):
        raise SheetNotFound(
            "La feuille n'est pas partagée par lien : dans Google Sheets, choisis « Tous les utilisateurs "
            "disposant du lien », ou lis-la avec ton compte Google.",
            "sheet_not_public",
        )
    try:
        return PublicSpreadsheet(sheet_id, content)
    except Exception as exc:  # fichier illisible
        logger.exception("Export Excel illisible")
        raise SheetAPIError(f"Fichier exporté illisible : {exc}", "public_export_unreadable", detail=str(exc))


# ---------- Fichier Excel importé depuis l'ordinateur (mode 3) ----------

EXCEL_MAX_BYTES = 10 * 1024 * 1024  # sous client_max_body_size de nginx/default.conf (20 Mo)
EXCEL_MAX_UNZIPPED = 100 * 1024 * 1024  # contenu décompressé : un fichier piégé ne doit pas remplir la mémoire


class ExcelFileError(SheetError):
    """Fichier envoyé refusé (400) : pas un .xlsx, trop gros, illisible."""

    status = 400


def check_excel_file(content: bytes) -> WorkbookSpreadsheet:
    """
    Vérifie un fichier envoyé depuis la page GoogleSheet avant de le garder : un classeur Excel (.xlsx, .xlsm) lisible,
    pas trop gros. Renvoie le document ouvert ; lève SheetError (400) sinon.
    """
    if not content:
        raise ExcelFileError("Choisis un fichier Excel (.xlsx).", "excel_file_required")
    if len(content) > EXCEL_MAX_BYTES:
        raise ExcelFileError(
            "Fichier trop volumineux.", "excel_too_big", max=EXCEL_MAX_BYTES // (1024 * 1024)
        )
    # Un .xlsx est une archive zip qui contient xl/workbook.xml ; un ancien .xls, un .ods ou un .csv n'en est pas un
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as archive:
            names = set(archive.namelist())
            unzipped = sum(info.file_size for info in archive.infolist())
    except zipfile.BadZipFile:
        names, unzipped = set(), 0
    if "xl/workbook.xml" not in names:
        raise ExcelFileError(
            "Ce fichier n'est pas un classeur Excel .xlsx : enregistre-le au format Excel, puis réessaie.", "excel_not_xlsx"
        )
    if unzipped > EXCEL_MAX_UNZIPPED:
        raise ExcelFileError("Fichier trop volumineux.", "excel_too_big", max=EXCEL_MAX_BYTES // (1024 * 1024))
    try:
        book = WorkbookSpreadsheet(content)
    except Exception as exc:  # fichier abîmé
        logger.warning("Fichier Excel illisible : %s", exc.__class__.__name__)
        raise ExcelFileError(f"Fichier Excel illisible : {exc}", "excel_unreadable", detail=str(exc))
    if not book.worksheet_titles():
        raise ExcelFileError("Le fichier ne contient aucun onglet.", "no_tabs")
    return book


def open_excel_spreadsheet(owner) -> WorkbookSpreadsheet:
    """Mode 3 : le fichier Excel importé par ce propriétaire, tel qu'il a été envoyé."""
    from .models import SheetWorkbook  # import différé : services ne dépend pas des modèles au chargement

    workbook = SheetWorkbook.objects.filter(user=owner).first()
    if workbook is None:
        raise SheetNotFound(
            "Aucun fichier Excel n'est importé : choisis-en un sur la page GoogleSheet.", "excel_file_missing"
        )
    return WorkbookSpreadsheet(bytes(workbook.content), workbook.name)


def worksheet_titles(spreadsheet) -> List[str]:
    """Noms des onglets du document, dans l'ordre (tous les modes)."""
    if isinstance(spreadsheet, WorkbookSpreadsheet):
        return spreadsheet.worksheet_titles()
    # Aussi appelée en mode compte Google : pas de détail dans les logs
    with google_errors():
        return [worksheet.title for worksheet in spreadsheet.worksheets()]


# Réponse 403 de Google quand l'API Google Sheets n'est pas activée dans le projet Google Cloud du client OAuth
_API_DISABLED_MARKERS = ("SERVICE_DISABLED", "has not been used in project", "it is disabled")


class GoogleSheetsApiDisabled(SheetConfigError):
    """API Google Sheets pas activée dans le projet Google Cloud : réglage du serveur, pas de la personne."""

    status = 503


def open_google_account_spreadsheet(owner, sheet_id: str, forget_unreadable: bool = True):
    """
    Mode 3 : feuille choisie dans le sélecteur de Google, lue avec le compte Google de la personne (drive.file).

    Feuille illisible (404, ou 403 : pas couverte par l'accès accordé) : SheetNotFound google_sheet_not_found, et la
    feuille enregistrée est oubliée si `forget_unreadable` (la page redemande de la choisir). 403 parce que l'API
    Google Sheets n'est pas activée dans le projet : GoogleSheetsApiDisabled, la feuille est gardée.
    """
    from accounts import drive  # import différé

    try:
        client = gspread.authorize(drive.fresh_credentials(owner))
    except drive.DriveError as exc:
        error = SheetConfigError(str(exc), exc.code)
        error.status = exc.status
        raise error
    with google_errors():
        try:
            return client.open_by_key(sheet_id)
        except (gspread.exceptions.SpreadsheetNotFound, PermissionError) as exc:
            # gspread transforme un 403 en PermissionError (ni APIError, ni erreur réseau : avant, une erreur 500)
            detail = str(exc.__cause__ or exc)
            if isinstance(exc, PermissionError) and any(marker in detail for marker in _API_DISABLED_MARKERS):
                logger.warning("API Google Sheets désactivée dans le projet Google Cloud (HTTP 403)")
                raise GoogleSheetsApiDisabled(
                    "L'API Google Sheets n'est pas activée pour ce site : préviens son administrateur.",
                    "google_sheets_api_disabled",
                )
            # Fichier supprimé, ou plus couvert par l'accès (accordé de nouveau après un retrait fait dans le compte
            # Google) : la feuille choisie est oubliée, la page GoogleSheet redemande de la choisir
            if forget_unreadable:
                drive.drop_chosen_sheet(owner)
            raise SheetNotFound(
                "Feuille introuvable ou plus autorisée : choisis-la de nouveau dans le sélecteur de Google.",
                "google_sheet_not_found",
            )


# Second essai de verify_google_sheet : l'accès donné par le sélecteur peut mettre un instant à être vu par l'API
VERIFY_RETRY_SECONDS = 2


class GoogleSheetNotGranted(SheetError):
    status = 409


def verify_google_sheet(owner, sheet_id: str) -> None:
    """
    Juste après le sélecteur de Google : la feuille choisie s'ouvre-t-elle avec l'accès accordé ? Choisir un fichier
    dans le sélecteur donne à Overfolio l'accès à ce fichier, si son appId est le numéro du projet du client OAuth
    (accounts/drive.py, settings_values). Un second essai après VERIFY_RETRY_SECONDS. Sinon la feuille serait
    enregistrée mais illisible : refusée tout de suite
    (google_sheet_not_granted), la feuille déjà enregistrée est gardée. Google injoignable : pas de verdict, la feuille
    est enregistrée.
    """
    from accounts import drive  # import différé

    for attempt in range(2):
        try:
            open_google_account_spreadsheet(owner, sheet_id, forget_unreadable=False)
            return
        except SheetNotFound:
            if attempt == 0:
                time.sleep(VERIFY_RETRY_SECONDS)  # accès au fichier pas encore visible chez Google : un second essai
                continue
        except SheetAPIError:
            return  # Google injoignable ou en erreur passagère : la lecture suivante le dira
        logger.warning(
            "Feuille illisible juste après le sélecteur de Google (appId du sélecteur : %s, projet du client OAuth : %s) : "
            "le sélecteur doit utiliser le numéro du projet du client OAuth ; Google Sheets API et Google Drive API "
            "activées dans ce projet",
            drive.settings_values()["app_id"] or "?",
            drive.client_project_number() or "?",
        )
        raise GoogleSheetNotGranted(
            "Google n'a pas donné à Overfolio l'accès à la feuille choisie. Choisis-la de nouveau ; si ça recommence, "
            "préviens l'administrateur du site.",
            "google_sheet_not_granted",
        )


def open_spreadsheet(settings):
    """
    Ouvre le document de `settings` (config.SheetSettings), selon son mode :

    - « public_link » (lien public) : feuille partagée « Tous les utilisateurs disposant du lien » : export Excel de
      toute la feuille.
    - « google » (compte Google, compte connecté) : feuille choisie dans le sélecteur de Google, lue avec son compte.
    - « excel » (fichier Excel importé depuis l'ordinateur) : la copie du fichier gardée en base.
    """
    mode = settings.mode
    if mode == "excel":
        return open_excel_spreadsheet(settings.owner)
    if mode == "google":
        return open_google_account_spreadsheet(settings.owner, settings.sheet_id)
    if mode == "public_link":
        return open_public_spreadsheet(settings.sheet_id)
    raise NoAccessConfigured(
        "Aucun accès configuré : colle le lien d'une feuille partagée par lien, choisis ta feuille avec ton compte "
        "Google, ou importe un fichier Excel.",
        "no_access_configured",
    )


def read_worksheet_values(spreadsheet, sheet_name: Optional[str] = None) -> List[List[Any]]:
    """Grille brute d'un onglet (le premier si sheet_name est vide)."""
    if isinstance(spreadsheet, WorkbookSpreadsheet):
        return spreadsheet.values(sheet_name)
    with google_errors():
        try:
            worksheet = spreadsheet.worksheet(sheet_name) if sheet_name else spreadsheet.get_worksheet(0)
        except gspread.exceptions.WorksheetNotFound:
            raise SheetNotFound(f"Onglet '{sheet_name}' introuvable.", "tab_not_found", tab=sheet_name)
        if worksheet is None:
            raise SheetNotFound("Le document ne contient aucun onglet.", "no_tabs")
        return _read_values(worksheet)
