"""
GET /api/data/<onglet>/ : les lignes d'un onglet copiées par googlesheet, avec ce que le site calcule à partir
d'elles (devise d'affichage, devises de history, mois prochain, total de la veille). Liste et synchronisation des
onglets restent dans googlesheet/data_views.py, sous la même adresse /api/data/.
"""
from django.http import JsonResponse
from rest_framework.decorators import api_view, permission_classes

from core.errors import error_response
from core.access import SignedInForRawTable
from fx.rates import ISO_CODES
from googlesheet.data_views import with_owner
from googlesheet.models import SheetTable
from googlesheet.schema import normalize_rows
from profiles.services import current_profile

from .currencies import HISTORY_TABLE, merged_rows
from .daily import previous_day, price_days
from .day_changes import day_changes
from .projection import projected_rows
from .trends import price_trends


# ?values=clean (défaut) : lignes lues par schema.py (noms canoniques, nombres, dates ISO) ; ?values=raw : cellules
# telles que la feuille les donne (page GoogleSheet).
# Pas ?format= : Django REST Framework le réserve au choix du rendu (URL_FORMAT_OVERRIDE) et répond 404.
VALUES = ("raw", "clean")


def _iso(value):
    return value.isoformat() if value else None


@api_view(["GET"])
@permission_classes([SignedInForRawTable])  # ?values=raw (page GoogleSheet) : membres ; sinon accès complet
@with_owner
def table_detail(request, owner, name):
    """GET /api/data/<onglet>/ : colonnes (dans l'ordre) et lignes d'une table (du compte connecté, sinon du site)."""
    return table_response(request, owner, name)


def table_response(request, owner, name):
    """
    Réponse de GET /api/data/<onglet>/ pour la table `name` du propriétaire `owner`. Sert aussi aux feuilles de démo
    (demo/views.py), qui passent le propriétaire de leur profil : les graphiques reçoivent la même chose.
    """
    try:
        table = SheetTable.objects.get(user=owner, name=name)
    except SheetTable.DoesNotExist:
        return error_response(
            f"Table '{name}' introuvable en base. Lance la synchronisation : python manage.py sync_sheets",
            "table_not_found",
            404,
            {"name": name},
        )

    # Valeurs de la feuille + ce que le site calcule avec les taux BCE (wealth/currencies.py) :
    # montants convertis en euros, et devises choisies sur le profil (graphique Patrimoine par devise)
    # ?currency=THB : montants dans la devise d'affichage choisie dans l'en-tête (pages Charts et Plan)
    display = (request.GET.get("currency") or "EUR").strip().upper()
    if display not in ISO_CODES:
        return error_response("Devise non valable.", "invalid_currency", 400)
    values = (request.GET.get("values") or "clean").strip().lower()
    if values not in VALUES:
        return error_response("Valeur de « values » non valable.", "invalid_values", 400, {"values": ", ".join(VALUES)})
    # ?projection=1 (graphiques de Flow et Envelopes) : history reçoit en plus le mois prochain, tiré de portfolio (projection.py)
    extra, projection = [], None
    if table.name == HISTORY_TABLE and request.GET.get("projection") == "1":
        extra, projection = projected_rows(table)
    # Visiteur (feuilles de démo seulement) : pas de profil, donc aucun choix de devises
    selected = (current_profile(request).chart_currencies or []) if request.user.is_authenticated else []
    columns, rows, added, available, unconverted = merged_rows(table, selected, display, extra=extra)
    clean = {}
    if values == "clean":
        normalized = normalize_rows(table.name, columns, rows)
        columns, rows = list(normalized.columns), normalized.rows
        clean = {
            "types": normalized.types,  # {colonne: date | amount | number | text}, colonnes connues seulement
            "sheet_names": normalized.sheet_names,  # {colonne: nom dans la feuille}, pour les messages d'erreur
            "invalid_cells": normalized.invalid_cells,  # cellules remplies mais illisibles, envoyées vides
        }
    return JsonResponse(
        {
            "name": table.name,
            "columns": columns,
            "header_row": table.header_row,
            "row_count": table.row_count,
            "synced_at": _iso(table.synced_at),
            "rows": rows,
            "currency": table.currency,  # devise des montants dans la feuille ; convertis en euros si ce n'est pas EUR
            "display_currency": display,  # devise des colonnes de montants de cette réponse
            "unconverted_rows": unconverted,  # lignes dont les montants sont vidés : pas de taux BCE pour ce jour
            "computed_columns": added,  # colonnes de devises calculées par le site
            "currencies_available": available,  # devises proposées dans « Patrimoine par devise »
            "rates_applied_at": _iso(table.rates_applied_at),
            "projection": projection,  # mois prochain ajouté : {date, rows, unconverted, source_date}, sinon null
            # portfolio : total du jour gardé le plus récent avant cette synchronisation (variation « 24h » de Snapshot) :
            # {date, assets, liabilities, prices: {ligne: prix}} dans la devise d'affichage, sinon null
            "previous_day": previous_day(table, display),
            # history avec ?projection=1 : prix gardés de chaque ligne, jour par jour (daily.py), pour les variations
            # sur quelques jours : {keys, days: [{date, prices}]} dans la devise d'affichage, sinon null
            "price_days": price_days(table, display) if request.GET.get("projection") == "1" else None,
            # history avec ?projection=1 : variation du jour Yahoo Finance de chaque ligne de portfolio (day_changes.py),
            # {ligne: {symbol, pct, currency, time}}, sinon null
            "day_changes": day_changes(table) if request.GET.get("projection") == "1" else None,
            # history avec ?projection=1 : dernier cours de chaque ligne sa moyenne sur 290 jours et sa droite de régression sur 20 ans (trends.py),
            # {ligne: {symbol, pct, price, average, sigmas, line, sigma, years, currency, date}}, sinon null
            "price_trends": price_trends(table) if request.GET.get("projection") == "1" else None,
            **clean,
        }
    )
