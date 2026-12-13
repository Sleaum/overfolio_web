"""
Paramètres d'accès au Google Sheet.

Ils sont saisis sur la page GoogleSheet et enregistrés en base (modèle SheetConfig), un jeu par compte connecté.
Tant que rien n'a été enregistré, rien n'est configuré (mode « none »).

Trois façons de lire la feuille (SheetSettings.mode), dans l'ordre de la page :
- « public_link » : le lien d'une feuille partagée « Tous les utilisateurs disposant du lien » -> export Excel ;
- « google » : compte Google de la personne connectée (feuille choisie dans le sélecteur de Google, scope drive.file) ;
- « excel » : fichier Excel importé depuis l'ordinateur, gardé en base (modèle SheetWorkbook, save_excel) ;
- « none » : rien de configuré.
(L'ancien mode « compte de service » a été retiré : migration googlesheet 0010.)

Propriétaire (`owner`) : le compte connecté (l'API exige une connexion : core/access.py). Chaque compte a sa propre
configuration (une ligne SheetConfig) et ses propres tables. Il n'y a plus de configuration « du site » ni de repli
sur le .env : les lignes sans utilisateur d'une ancienne installation se suppriment avec `manage.py delete_site_data`.

La configuration est lue une fois par opération (load_settings : une requête) puis passée telle quelle :
open_spreadsheet, sync_sheets et les vues travaillent sur ce SheetSettings.
"""
import datetime
import os
import re
from dataclasses import dataclass
from types import MappingProxyType
from typing import Dict, List, Mapping, Optional

from django.db import IntegrityError, transaction

from .models import SheetConfig, SheetWorkbook

DEFAULT_TABS = ["portfolio", "inout", "stock", "budget", "history"]


@dataclass(frozen=True)
class Field:
    """Un champ de la configuration (colonne de SheetConfig) et sa valeur quand il est vide."""

    name: str
    default: str = ""


FIELDS = (
    Field("sheet_id"),
    # Nom affiché de la feuille choisie dans le sélecteur de Google (mode compte Google) ; vide en lien public
    Field("doc_name"),
    Field("sync_tabs", default=",".join(DEFAULT_TABS)),
)

FIELD_NAMES = [field.name for field in FIELDS]
# Gardés quand un enregistrement ne les contient pas : les onglets, réglés sur la page à part du formulaire de
# connexion (save_tabs)
KEPT_WHEN_ABSENT = {"sync_tabs"}

_SHEET_URL_RE = re.compile(r"/spreadsheets/d/([a-zA-Z0-9_-]+)")


def normalize_sheet_id(value: str) -> str:
    """Accepte l'identifiant seul ou l'URL complète du document."""
    value = (value or "").strip()
    match = _SHEET_URL_RE.search(value)
    return match.group(1) if match else value


def parse_tabs(raw: str) -> List[str]:
    return [name.strip() for name in (raw or "").split(",") if name.strip()]


def request_owner(request):
    """
    Propriétaire d'une requête : le compte connecté. Les vues de l'API ne sont atteintes qu'avec une session
    (core/access.py) ; sans elle, None, et rien n'est lu ni écrit pour personne.
    """
    user = getattr(request, "user", None)
    return user if user is not None and user.is_authenticated else None


def default_values() -> Dict[str, str]:
    """Valeurs de départ d'un compte : rien de configuré."""
    return {field.name: field.default for field in FIELDS}


def _row_values(row: SheetConfig) -> Dict[str, str]:
    """Valeurs d'une ligne enregistrée ; un champ vide reprend sa valeur par défaut."""
    values = {field.name: getattr(row, field.name) or field.default for field in FIELDS}
    values["method"] = row.method or ""
    return values


# Clé du document en mode Excel (SheetTable.source) : un seul fichier par propriétaire, qu'on remplace en l'important de
# nouveau. Ses tables restent donc celles du « même document » d'un import à l'autre, comme une feuille Google mise à jour.
EXCEL_DOCUMENT = "excel"


def _mode(values: Mapping[str, str]) -> str:
    if values.get("method") == "excel":
        return "excel" if values.get("doc_name") else "none"
    if not normalize_sheet_id(values.get("sheet_id", "")):
        return "none"
    return "google" if values.get("method") == "google" else "public_link"


@dataclass(frozen=True)
class SheetSettings:
    """
    Configuration en vigueur d'un propriétaire, lue une fois (load_settings) puis passée telle quelle.

    `values` : toutes les valeurs, et « method » ; en lecture seule.
    `source` : « page » (enregistrée sur la page GoogleSheet), « none » (compte sans configuration).
    """

    owner: object
    source: str
    values: Mapping[str, str]
    updated_at: Optional[datetime.datetime] = None

    @property
    def method(self) -> str:
        return self.values.get("method", "")

    @property
    def mode(self) -> str:
        """'google' (compte Google), 'public_link' (lien d'une feuille partagée), 'excel' (fichier importé) ou 'none'."""
        return _mode(self.values)

    @property
    def document(self) -> str:
        """Clé du document lu (SheetTable.source) : l'identifiant de la feuille Google, ou « excel »."""
        return EXCEL_DOCUMENT if self.mode == "excel" else self.sheet_id

    @property
    def sheet_id(self) -> str:
        return normalize_sheet_id(self.values["sheet_id"])

    @property
    def doc_name(self) -> str:
        """Nom affiché de la feuille (mode compte Google) ou du fichier (mode Excel), sinon ""."""
        return self.values["doc_name"]

    @property
    def tabs(self) -> List[str]:
        """Onglets à synchroniser : ceux de la page, sinon la liste par défaut."""
        return parse_tabs(self.values["sync_tabs"]) or list(DEFAULT_TABS)


def _saved_row(owner=None) -> Optional[SheetConfig]:
    return SheetConfig.objects.filter(user=owner).order_by("pk").first()


def settings_from_row(row: Optional[SheetConfig], owner=None) -> SheetSettings:
    """Configuration en vigueur, d'après la ligne enregistrée du propriétaire (ou son absence) : aucune requête."""
    if row is None:
        return SheetSettings(owner, "none", MappingProxyType({**default_values(), "method": ""}))
    return SheetSettings(owner, "page", MappingProxyType(_row_values(row)), row.updated_at)


def load_settings(owner=None) -> SheetSettings:
    """Configuration en vigueur : celle enregistrée depuis la page, sinon le .env (site) ou rien (compte). Une requête."""
    return settings_from_row(_saved_row(owner), owner)


def google_view(owner=None) -> dict:
    """Mode 3 (compte Google) : disponible sur ce serveur ? personne connectée ? accès à une feuille accordé ?"""
    from accounts import drive  # import différé : accounts dépend des modèles

    account = getattr(owner, "google_account", None) if owner is not None else None
    return {
        "available": drive.is_configured(),
        "signed_in": owner is not None,
        "authorized": drive.is_authorized(owner),
        "email": account.email if account else "",
    }


def excel_view(owner=None) -> Optional[dict]:
    """Mode 3 : le fichier Excel importé (nom, taille, date), sans son contenu ; None s'il n'y en a pas."""
    workbook = SheetWorkbook.objects.filter(user=owner).only("name", "size", "uploaded_at").first()
    if workbook is None:
        return None
    return {"name": workbook.name, "size": workbook.size, "uploaded_at": workbook.uploaded_at.isoformat()}


def public_view(settings: SheetSettings) -> dict:
    """Ce que la page reçoit : la configuration en vigueur du compte."""
    return {
        "source": settings.source,
        "mode": settings.mode,
        "method": settings.method,
        "google": google_view(settings.owner),
        # Fichier importé : lu seulement en mode Excel (les autres modes le suppriment), une requête de plus
        "excel": excel_view(settings.owner) if settings.method == "excel" else None,
        "updated_at": settings.updated_at.isoformat() if settings.updated_at else None,
        "values": {field: settings.values[field] for field in FIELD_NAMES},
    }


class ConfigInvalid(Exception):
    """Saisie invalide : errors = {champ: message en français}, codes = {champ: code} pour le site."""

    def __init__(self, errors: Dict[str, str], codes: Dict[str, str]):
        super().__init__("; ".join(errors.values()))
        self.errors = errors
        self.codes = codes


def save(data: dict, owner=None, verify=None) -> SheetSettings:
    """
    Enregistre les valeurs saisies sur la page ; renvoie la configuration enregistrée.

    method="google" (compte connecté seulement) : feuille choisie dans le sélecteur de Google ; sinon, lien d'une
    feuille partagée par lien. L'identifiant du document (sheet_id, ou l'adresse complète) est obligatoire.
    Le fichier Excel d'un import précédent (mode 3) est alors supprimé : il ne sert plus. Le mode Excel s'enregistre
    avec save_excel. `verify(owner, sheet_id)` (mode compte Google, services.verify_google_sheet) : appelé une fois la
    saisie valide, avant d'écrire ; ses erreurs (SheetError) remontent, rien n'est écrit.
    """
    row = _saved_row(owner)
    google_mode = data.get("method") == "google"
    if google_mode:
        _check_google_mode(owner)
    values = _merge(data, settings_from_row(row, owner).values)
    _tidy(values)
    _validate(values, google_mode)
    values["method"] = "google" if google_mode else ""
    if google_mode and verify is not None:
        verify(owner, values["sheet_id"])
    if not google_mode:
        values["doc_name"] = ""  # le nom ne vient que du sélecteur de Google
    with transaction.atomic():
        stored = _store(owner, values, row)
        SheetWorkbook.objects.filter(user=owner).delete()
    return settings_from_row(stored, owner)


def save_excel(name: str, content: bytes, owner=None) -> SheetSettings:
    """
    Mode 3 : garde le fichier Excel importé (vérifié avant : services.check_excel_file) à la place du précédent, et
    passe la configuration en mode Excel. Les onglets à synchroniser ne changent pas.
    """
    name = (name or "").replace("\\", "/").rsplit("/", 1)[-1].strip()[:200] or "classeur.xlsx"
    row = _saved_row(owner)
    values = dict(settings_from_row(row, owner).values)
    values.update({"method": "excel", "sheet_id": "", "doc_name": name})
    with transaction.atomic():
        workbook = SheetWorkbook.objects.filter(user=owner).first() or SheetWorkbook(user=owner)
        workbook.name, workbook.content, workbook.size = name, content, len(content)
        workbook.save()
        stored = _store(owner, values, row)
    return settings_from_row(stored, owner)


def _check_google_mode(owner) -> None:
    from accounts import drive

    if owner is None:
        raise ConfigInvalid({"method": "Le mode compte Google demande d'être connecté."}, {"method": "google_requires_account"})
    if not drive.is_authorized(owner):
        raise ConfigInvalid(
            {"method": "Autorise d'abord l'accès à une feuille avec ton compte Google."}, {"method": "google_not_authorized"}
        )


def _merge(data: dict, current: Mapping[str, str]) -> Dict[str, str]:
    """Valeurs saisies, complétées par celles en vigueur pour les champs gardés quand ils manquent (onglets)."""
    values = {}
    for field in FIELD_NAMES:
        raw = data.get(field, current[field] if field in KEPT_WHEN_ABSENT else "")
        if not isinstance(raw, str):
            raw = "" if raw is None else str(raw)
        values[field] = raw.strip()
    return values


def _tidy(values: Dict[str, str]) -> None:
    """Forme enregistrée : identifiant du document seul, onglets sans espaces."""
    values["sheet_id"] = normalize_sheet_id(values["sheet_id"])
    values["sync_tabs"] = ",".join(parse_tabs(values["sync_tabs"]))


def _validate(values: Dict[str, str], google_mode: bool) -> None:
    """Lève ConfigInvalid avec un message et un code stable par champ en erreur."""
    errors = {}
    codes = {}  # même erreur, en code stable : le site l'affiche dans la langue choisie
    if not values["sheet_id"]:
        if google_mode:
            errors["sheet_id"] = "Choisis ta feuille dans le sélecteur de Google."
            codes["sheet_id"] = "google_sheet_required"
        else:
            errors["sheet_id"] = "Colle le lien du Google Sheet."
            codes["sheet_id"] = "sheet_link_required"
    if not values["sync_tabs"]:
        errors["sync_tabs"] = "Indique au moins un onglet à synchroniser."
        codes["sync_tabs"] = "sync_tabs_required"
    if errors:
        raise ConfigInvalid(errors, codes)


def _store(owner, values: Dict[str, str], row: Optional[SheetConfig] = None) -> SheetConfig:
    """
    Écrit la ligne du propriétaire (`row`, déjà lue, ou une nouvelle). Si deux enregistrements se croisent,
    le second relit la ligne créée entre-temps et la met à jour.
    """
    for attempt in range(2):
        if attempt:
            row = _saved_row(owner)
        row = row or SheetConfig(user=owner)
        for field, value in values.items():
            setattr(row, field, value)
        try:
            with transaction.atomic():
                row.save()
            return row
        except IntegrityError:  # ligne créée entre-temps (contrainte : une configuration par propriétaire)
            if attempt:
                raise
    return row


def save_tabs(raw, owner=None) -> SheetSettings:
    """
    Enregistre seulement la liste des onglets à synchroniser (section Onglet de la page GoogleSheet) ;
    renvoie la configuration enregistrée.

    Sans ligne enregistrée, une ligne est créée avec ces onglets et rien d'autre (aucun mode d'accès).
    « Effacer ces paramètres » (reset) la supprime.
    """
    tabs = parse_tabs(raw if isinstance(raw, str) else "")
    if not tabs:
        raise ConfigInvalid({"sync_tabs": "Indique au moins un onglet à synchroniser."}, {"sync_tabs": "sync_tabs_required"})
    row = _saved_row(owner)
    if row is None:
        values = dict(settings_from_row(None, owner).values)
        row = _store(owner, {**values, "sync_tabs": ",".join(tabs)})
    else:
        row.sync_tabs = ",".join(tabs)
        row.save()
    return settings_from_row(row, owner)


def reset(owner=None) -> SheetSettings:
    """
    Supprime les valeurs saisies, et le fichier Excel importé : plus rien n'est configuré pour ce compte.
    """
    with transaction.atomic():
        SheetConfig.objects.filter(user=owner).delete()
        SheetWorkbook.objects.filter(user=owner).delete()
    return settings_from_row(None, owner)


# ---------- Feuille modèle (page Tutorial) ----------

_SHEET_ID = re.compile(r"^[A-Za-z0-9_-]{20,100}$")


def template_copy_url() -> Optional[str]:
    """
    Lien « Créer une copie » de la feuille modèle (onglets, colonnes, exemples et listes déroulantes déjà en place),
    proposé par la page Tutorial. SHEET_TEMPLATE_URL dans le .env : le lien de la feuille, ou son seul identifiant.
    La feuille doit être partagée « Tous les utilisateurs disposant du lien » en lecture. None si absent ou illisible.
    """
    value = os.getenv("SHEET_TEMPLATE_URL", "").strip()
    match = re.search(r"/spreadsheets/d/([A-Za-z0-9_-]+)", value)
    sheet_id = match.group(1) if match else value
    if not _SHEET_ID.match(sheet_id):
        return None
    return f"https://docs.google.com/spreadsheets/d/{sheet_id}/copy"
