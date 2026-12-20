from django.http import JsonResponse
from rest_framework.decorators import api_view

from core.errors import error_response

from .markets import market_series, update_markets
from .models import MacroFetch, MacroPoint
from .sources import JOBS, SERIES, SOURCES
from .update import update_macro


@api_view(["GET"])  # accès complet (permission par défaut de l'API) : la rubrique Macro n'est pas ouverte aux membres
def macro(request):
    """
    GET /api/macro/?series=policy_rate,rate_10y : valeurs des indicateurs demandés, zone par zone, triées par période
    ({"series": {clé: {"freq", "sources", "points": {zone: [[AAAA-MM-JJ, valeur], …]}}}, "sources", "error"}).
    Relues au passage chez la source (au plus une fois par jour) ; source injoignable : les valeurs en base servent,
    `error` le dit. Communes à tous : rien du compte.
    """
    keys = [item for item in request.GET.get("series", "").split(",") if item]
    if not keys or any(key not in SERIES for key in keys):
        return error_response("Indicateur inconnu.", "invalid_macro_series", 400)
    keys = list(dict.fromkeys(keys))
    update = update_macro(keys)

    series = {key: {"freq": SERIES[key]["freq"], "sources": SERIES[key]["sources"], "points": {}} for key in keys}
    rows = MacroPoint.objects.filter(series__in=keys).order_by("series", "area", "period")
    for key, area, period, value in rows.values_list("series", "area", "period", "value"):
        series[key]["points"].setdefault(area, []).append([period.isoformat(), value])

    jobs = {name for key in keys for name in SERIES[key]["jobs"]}
    fetched = {item.job: item for item in MacroFetch.objects.filter(job__in=jobs)}
    sources = {}
    for name in sorted(jobs):
        code = JOBS[name]["source"]
        updated = fetched[name].updated_at if name in fetched else None
        known = sources.get(code, {}).get("updated")
        stamp = updated.isoformat() if updated else None
        sources[code] = {**SOURCES[code], "updated": min(filter(None, [known, stamp]), default=None)}
    return JsonResponse({"series": series, "sources": sources, "error": update.error})


@api_view(["GET"])  # accès complet, comme GET /api/macro/
def markets(request):
    """
    GET /api/macro/markets/ : indices boursiers, volatilité, or, pétrole et dollar de la page Markets
    ({"markets": [{key, symbol, kind, zone, currency, daily, weekly}], "error"}). Cours relus chez Yahoo au passage
    (au plus une fois par heure par symbole) ; Yahoo injoignable : les cours en base servent, `error` le dit.
    """
    error = update_markets()
    return JsonResponse({"markets": market_series(), "error": error})
