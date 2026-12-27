import datetime

from django.http import JsonResponse
from rest_framework.decorators import api_view, permission_classes, throttle_classes

from core.access import Anyone
from core.errors import error_response
from core.throttles import OPEN_THROTTLES
from fx.rates import ISO_CODES, RateBook

from .assets import ASSETS, BIG_MAC_LOOKBACK_DAYS, asset_points, update_assets
from .models import BenchmarkPrice
from .yahoo import BENCHMARKS, update_benchmarks

LOOKBACK_DAYS = 10  # avant `from` : le cours du premier relevé, même un lundi ou après un jour férié


# Codes d'erreur de chaque route : identifiant inconnu, devise inconnue, date de début illisible
BENCHMARK_CODES = ("invalid_benchmark", "invalid_benchmark_currency", "invalid_benchmark_date")
ASSET_CODES = ("invalid_asset", "invalid_asset_currency", "invalid_asset_date")


def _read_query(request, known, what, codes):
    """
    Paramètres ids, currency et from -> (identifiants sans doublon, devise, date ou None, None), sinon (…, réponse 400).
    `what` : ce que les identifiants désignent, pour le message ; `codes` : les trois codes d'erreur ci-dessus.
    """
    unknown_id, unknown_currency, unreadable_date = codes
    ids = list(dict.fromkeys(item for item in request.GET.get("ids", "").split(",") if item))
    currency = request.GET.get("currency", "EUR").upper()
    if any(item not in known for item in ids):
        return ids, currency, None, error_response(f"{what} inconnu.", unknown_id, 400)
    if currency not in ISO_CODES:
        return ids, currency, None, error_response("Devise inconnue.", unknown_currency, 400)
    since = None
    if request.GET.get("from"):
        try:
            since = datetime.date.fromisoformat(request.GET["from"])
        except ValueError:
            return ids, currency, None, error_response("Date de début illisible.", unreadable_date, 400)
    return ids, currency, since, None


@api_view(["GET"])
@permission_classes([Anyone])  # données publiques, aussi pour Charts en démo (visiteurs) : core/member_routes.json
@throttle_classes(OPEN_THROTTLES)
def benchmarks(request):
    """
    GET /api/benchmarks/?ids=sp500,cac40&currency=EUR&from=2024-01-31 : cours ajustés des ETF de comparaison,
    convertis dans `currency` avec les taux BCE (jour sans taux : écarté), depuis `from`. Sans `ids` : la liste des ETF
    proposés seulement. Cours mis à jour au passage (au plus une fois par heure). Communs à tous : rien du compte.
    """
    ids, currency, since, refusal = _read_query(request, BENCHMARKS, "ETF de comparaison", BENCHMARK_CODES)
    if refusal:
        return refusal
    if since is not None:
        since -= datetime.timedelta(days=LOOKBACK_DAYS)
    update = update_benchmarks(ids)
    book = RateBook(since=since) if ids else None
    series = []
    for key in ids:
        symbol = BENCHMARKS[key]["symbol"]
        prices = BenchmarkPrice.objects.filter(symbol=symbol).order_by("date")
        if since is not None:
            prices = prices.filter(date__gte=since)
        points = []
        for day, close, native in prices.values_list("date", "close", "currency"):
            source, target = book.rate(native, day), book.rate(currency, day)
            if source and target:
                points.append([day.isoformat(), round(close / source * target, 6)])
        series.append({"id": key, **BENCHMARKS[key], "points": points})
    return JsonResponse(
        {
            "currency": currency,
            "available": [{"id": key, **value} for key, value in BENCHMARKS.items()],
            "series": series,
            "error": update.error,
        }
    )


@api_view(["GET"])
@permission_classes([Anyone])  # comme les ETF de comparaison : Charts en démo (visiteurs)
@throttle_classes(OPEN_THROTTLES)
def assets(request):
    """
    GET /api/benchmarks/assets/?ids=gold,corn&currency=EUR&from=2024-01-31 : prix d'une unité de chaque actif (bitcoin,
    once d'or, tonne de maïs, Big Mac, baril de Brent) dans `currency`, depuis `from` ({"currency", "series": [{"id",
    "points": [[jour, prix]]}], "error"}). Cours relus au passage (Yahoo : au plus une fois par heure ; Big Mac : quand
    une édition a pu sortir) ; source injoignable : ceux en base servent, `error` le dit. Communs à tous.
    """
    ids, currency, since, refusal = _read_query(request, ASSETS, "Actif", ASSET_CODES)
    if refusal:
        return refusal
    update = update_assets(ids) if ids else None
    earliest = since - datetime.timedelta(days=BIG_MAC_LOOKBACK_DAYS) if since else None
    book = RateBook(since=earliest) if ids else None
    return JsonResponse(
        {
            "currency": currency,
            "series": [{"id": key, "points": asset_points(key, currency, book, since)} for key in ids],
            "error": update.error.replace("benchmarks_", "assets_") if update else "",
        }
    )
