import os
from functools import wraps

from django.core.cache import cache
from django.http import JsonResponse
from rest_framework.decorators import api_view, permission_classes, throttle_classes

from core.errors import error_response
from core.access import SignedIn
from core.throttles import SYNC_THROTTLES

from . import config, history_copy, services
from .models import SheetTable
from .services import SheetError, check_excel_file, open_spreadsheet, verify_google_sheet, worksheet_titles
from .sync import sync_sheets

# Délai minimal entre deux synchronisations de la même table (secondes)
SYNC_COOLDOWN = int(os.getenv("SYNC_COOLDOWN_SECONDS", "10"))


def _sort_key(table: SheetTable, order=None):
    """Ordre des onglets : celui de la liste de synchronisation d'abord, puis les autres par nom."""
    order = order if order is not None else config.DEFAULT_TABS
    if table.name in order:
        return (0, order.index(table.name), table.name)
    return (1, 0, table.name)


def _owner_key(owner):
    """Verrou de synchronisation : un par compte (« site » : commande lancée sans compte, données d'avant les comptes)."""
    return "site" if owner is None else f"user-{owner.pk}"


def _iso(value):
    return value.isoformat() if value else None


def with_owner(view):
    """
    Passe à la vue le propriétaire de la requête (le site, ou le compte connecté), après `request`.

    C'est le compte de la session : les permissions de l'API (core/access.py) ont déjà refusé une requête sans
    session (401), avant la vue.
    """

    @wraps(view)
    def wrapper(request, *args, **kwargs):
        return view(request, config.request_owner(request), *args, **kwargs)

    return wrapper


def _sync_locked(settings, lock_name, tabs=None):
    """
    Synchronise sous un verrou : deux clics rapprochés ne relisent pas deux fois la feuille.

    Renvoie (résultats, None), ou (None, réponse d'erreur) : 429 si une synchronisation vient d'avoir lieu, sinon
    l'erreur du document. Le verrou dure SYNC_COOLDOWN secondes après un succès ; il est libéré tout de suite si le
    document ne s'ouvre pas ou si aucun onglet n'est enregistré, pour qu'on puisse réessayer après avoir corrigé.
    """
    lock_key = f"sheet-sync-lock:{_owner_key(settings.owner)}:{lock_name}"
    if not cache.add(lock_key, 1, SYNC_COOLDOWN):
        return None, error_response(
            f"Synchronisation déjà faite à l'instant, réessaie dans {SYNC_COOLDOWN} secondes.",
            "sync_too_soon",
            429,
            {"seconds": SYNC_COOLDOWN},
        )
    try:
        results = sync_sheets(settings, tabs=tabs)
    except SheetError as exc:
        cache.delete(lock_key)
        return None, error_response(str(exc), exc.code, exc.status, exc.params)
    if not any(result.ok for result in results):
        cache.delete(lock_key)
    return results, None


@api_view(["GET"])
@permission_classes([SignedIn])  # ouvert aux membres (page GoogleSheet) : core/access.py
@with_owner
def table_list(request, owner):
    """GET /api/data/ : liste des tables recopiées en base (celles du compte connecté)."""
    settings = config.load_settings(owner)
    order = settings.tabs
    # current : la table vient du document configuré (feuille ou fichier) ; source vide (tables d'avant ce champ) :
    # inconnue, comptée comme à jour. Le suivi des étapes de la page s'en sert pour l'étape Actualisation.
    document = settings.document if settings.mode != "none" else None
    tables = sorted(SheetTable.objects.filter(user=owner), key=lambda table: _sort_key(table, order))
    return JsonResponse(
        [
            {
                "name": t.name,
                "row_count": t.row_count,
                "synced_at": _iso(t.synced_at),
                "current": document is not None and t.source in ("", document),
            }
            for t in tables
        ],
        safe=False,
    )


@api_view(["POST"])
@permission_classes([SignedIn])  # ouvert aux membres (page GoogleSheet) : core/access.py
@throttle_classes(SYNC_THROTTLES)  # limite propre aux synchronisations (core/throttles.py)
@with_owner
def table_sync(request, owner, name):
    """
    POST /api/data/<onglet>/sync/ : relit l'onglet dans Google Sheets et met la base à jour.
    Seuls les onglets de la liste de synchronisation sont acceptés.
    """
    settings = config.load_settings(owner)
    if name not in settings.tabs:
        return error_response(f"Onglet '{name}' non synchronisable", "tab_not_syncable", 404, {"name": name})

    results, error = _sync_locked(settings, name, tabs=[name])
    if error:
        return error
    result = results[0]
    if not result.ok:
        return error_response(result.message or "Synchronisation impossible", result.code or "sync_failed", 502, result.params)

    return JsonResponse({"name": name, "row_count": result.rows, "columns": result.columns})


@api_view(["POST"])
@permission_classes([SignedIn])  # ouvert aux membres (page GoogleSheet) : core/access.py
@throttle_classes(SYNC_THROTTLES)  # limite propre aux synchronisations (core/throttles.py)
@with_owner
def sync_all(request, owner):
    """
    POST /api/data/sync/ : relit tous les onglets de la liste de synchronisation et met la base à jour.
    Un onglet en erreur garde ses anciennes données et n'empêche pas les autres.
    200 si au moins un onglet a été enregistré, 502 si aucun.
    """
    results, error = _sync_locked(config.load_settings(owner), "__all__")
    if error:
        return error

    summary = _sync_summary(results)
    if not summary["saved"]:
        detail = " ; ".join(f"{t['name']} : {t['message'] or 'erreur'}" for t in summary["tabs"])
        return error_response(f"Aucun onglet n'a pu être actualisé ({detail})", "no_tab_saved", 502, tabs=summary["tabs"])
    return JsonResponse(summary)


@api_view(["GET", "POST"])
@permission_classes([SignedIn])  # ouvert aux membres (page GoogleSheet) : core/access.py
@throttle_classes(SYNC_THROTTLES)  # chaque appel relit portfolio et history dans Google : limite des synchronisations
@with_owner
def history_copy_view(request, owner):
    """
    Relevé du mois (page GoogleSheet > Monthly copy) : recopie les lignes de portfolio (sans la colonne A, valeurs
    seulement) à la suite de history, dans la feuille Google elle-même (googlesheet/history_copy.py).

    GET : aperçu, rien n'est écrit. POST {"rows": <nombre de l'aperçu>, "confirm_duplicate": bool} : copie, puis
    actualise l'onglet history sur le site s'il est dans la liste des onglets (`synced`). Deux copies rapprochées sont
    refusées (429 history_copy_running) : un double clic ne colle pas deux fois.
    """
    settings = config.load_settings(owner)
    try:
        if request.method == "GET":
            return JsonResponse(history_copy.preview(settings))
        lock_key = f"history-copy-lock:{_owner_key(owner)}"
        if not cache.add(lock_key, 1, SYNC_COOLDOWN):
            return error_response("Copie déjà faite à l'instant.", "history_copy_running", 429, {"seconds": SYNC_COOLDOWN})
        rows = request.data.get("rows") if isinstance(request.data, dict) else None
        try:
            result = history_copy.copy(
                settings,
                confirm_duplicate=bool(request.data.get("confirm_duplicate")) if isinstance(request.data, dict) else False,
                expected_rows=rows if isinstance(rows, int) else None,
            )
        except SheetError:
            cache.delete(lock_key)  # rien n'a été collé : on peut réessayer tout de suite
            raise
    except SheetError as exc:
        return error_response(str(exc), exc.code, exc.status, exc.params)

    synced = False
    if history_copy.TARGET_TAB in settings.tabs:
        results, error = _sync_locked(settings, history_copy.TARGET_TAB, tabs=[history_copy.TARGET_TAB])
        synced = error is None and bool(results) and results[0].ok
    return JsonResponse({**result, "copied": True, "synced": synced})


def _sync_summary(results) -> dict:
    """Réponse d'une synchronisation : résultat par onglet, enregistrés, en échec, tables retirées, taux BCE."""
    tabs = [
        {"name": r.tab, "ok": r.ok, "row_count": r.rows, "message": r.message, "code": r.code, "params": r.params}
        for r in results
    ]
    saved = sum(1 for r in results if r.ok)
    return {
        "tabs": tabs,
        "saved": saved,
        "failed": len(tabs) - saved,
        # tables d'un autre document retirées (la feuille a changé sur la page GoogleSheet)
        "removed": getattr(results, "removed", []),
        "fx": getattr(results, "computed", {}).get("fx", {}),  # taux BCE : date du dernier taux, erreur éventuelle (fx_unreachable…)
    }


@api_view(["POST"])
@permission_classes([SignedIn])  # ouvert aux membres (page GoogleSheet) : core/access.py
@throttle_classes(SYNC_THROTTLES)  # un import relit le fichier : même limite que les synchronisations
@with_owner
def excel_upload(request, owner):
    """
    POST /api/sheet-config/excel/ (multipart, champ `file`) : mode 3 de la page GoogleSheet, un fichier Excel importé
    depuis l'ordinateur. Le fichier est vérifié (classeur .xlsx lisible, 10 Mo au plus), gardé à la place du précédent,
    la configuration passe en mode Excel, puis ses onglets sont lus tout de suite, comme avec « Tout actualiser ».

    200 -> {"config": comme GET /api/sheet-config/, "sync": comme POST /api/data/sync/ (onglets en échec compris)}.
    400 excel_file_required, excel_too_big, excel_not_xlsx, excel_unreadable, no_tabs : rien n'est changé.
    """
    upload = request.FILES.get("file")
    if upload is None:
        return error_response("Choisis un fichier Excel (.xlsx).", "excel_file_required", 400)
    try:
        content = upload.read(services.EXCEL_MAX_BYTES + 1)
        check_excel_file(content)
    except SheetError as exc:
        return error_response(str(exc), exc.code, exc.status, exc.params)
    settings = config.save_excel(upload.name, content, owner)
    results, error = _sync_locked(settings, "__excel__")
    if error:
        return error
    return JsonResponse({"config": config.public_view(settings), "sync": _sync_summary(results)})


def _save_form(request, save):
    """
    PUT d'un formulaire de configuration : (SheetSettings, None) une fois `save(données)` fait, ou (None, réponse 400)
    si le corps n'est pas un objet JSON (invalid_json) ou si la saisie est incomplète (form_incomplete, avec
    `fields` et `field_codes` par champ).
    """
    if not isinstance(request.data, dict):
        return None, error_response("Corps JSON attendu", "invalid_json", 400)
    try:
        return save(request.data), None
    except config.ConfigInvalid as exc:
        return None, error_response("Formulaire incomplet", "form_incomplete", 400, fields=exc.errors, field_codes=exc.codes)


@api_view(["GET", "PUT", "DELETE"])
@permission_classes([SignedIn])  # ouvert aux membres (page GoogleSheet) : core/access.py
@with_owner
def sheet_config(request, owner):
    """
    /api/sheet-config/ : paramètres d'accès au Google Sheet (page GoogleSheet).

    GET    -> valeurs enregistrées pour le compte connecté (vides au départ).
    PUT    -> enregistre les valeurs saisies : {"sheet_id": lien ou identifiant} (lien public), ou
              {"method": "google", "sheet_id": …} (feuille choisie avec le compte Google, compte connecté).
              400 avec {"error", "code", "fields": {champ: message}, "field_codes": {champ: code}} si la saisie est incomplète.
              Mode compte Google : 409 google_sheet_not_granted si la feuille choisie ne s'ouvre pas avec l'accès
              accordé (rien n'est écrit), 503 google_sheets_api_disabled.
    DELETE -> efface la configuration du compte (et le fichier Excel gardé).
    """
    if request.method == "PUT":
        try:
            # Mode compte Google : la feuille choisie doit s'ouvrir avec l'accès accordé (google_sheet_not_granted)
            settings, error = _save_form(request, lambda data: config.save(data, owner, verify=verify_google_sheet))
        except SheetError as exc:
            return error_response(str(exc), exc.code, exc.status, exc.params)
        if error:
            return error
    elif request.method == "DELETE":
        settings = config.reset(owner)
    else:
        settings = config.load_settings(owner)
    return JsonResponse(config.public_view(settings))


@api_view(["GET", "PUT"])
@permission_classes([SignedIn])  # ouvert aux membres (page GoogleSheet) : core/access.py
@with_owner
def sheet_tabs(request, owner):
    """
    /api/sheet-config/tabs/ : onglets du document (section Onglet de la page GoogleSheet).

    GET -> onglets lus dans le document, pour les proposer. Fonctionne dans tous les modes (lien public, compte Google,
           fichier Excel importé).
    PUT -> {"sync_tabs": "portfolio, budget"} : enregistre seulement la liste des onglets à synchroniser,
           renvoie les paramètres comme GET /api/sheet-config/. Liste vide : 400 form_incomplete,
           avec field_codes {"sync_tabs": "sync_tabs_required"}.
    """
    if request.method == "PUT":
        settings, error = _save_form(request, lambda data: config.save_tabs(data.get("sync_tabs"), owner))
        return error or JsonResponse(config.public_view(settings))
    settings = config.load_settings(owner)
    try:
        tabs = worksheet_titles(open_spreadsheet(settings))
    except SheetError as exc:
        return error_response(str(exc), exc.code, exc.status, exc.params)
    return JsonResponse({"mode": settings.mode, "tabs": tabs, "selected": settings.tabs})
