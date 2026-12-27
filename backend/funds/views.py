from django.http import JsonResponse
from rest_framework.decorators import api_view, permission_classes, throttle_classes

from core.access import Anyone, SignedIn
from core.throttles import OPEN_THROTTLES

from .catalog import FUNDS
from .ishares import HOLDINGS_URL, update_funds
from .models import Fund


def funds_view():
    """Catalogue des indices, avec leur composition en base (vide tant qu'elle n'a pas été lue)."""
    stored = {fund.key: fund for fund in Fund.objects.prefetch_related("exposures")}
    items = []
    for key, item in FUNDS.items():
        fund = stored.get(key)
        exposures = {"area": [], "sector": []}
        if fund is not None:
            for exposure in sorted(fund.exposures.all(), key=lambda e: -e.weight):
                exposures.setdefault(exposure.dimension, []).append([exposure.name, round(exposure.weight, 6)])
        items.append(
            {
                "key": key,
                "index": item["index"],
                "names": item["names"],
                "tickers": item["tickers"],
                "exclude": item["exclude"],
                "source": fund.source if fund else "",
                "url": HOLDINGS_URL.format(product=item["product"]).replace("/x/latest-holdings.csv", "/"),
                "as_of": fund.as_of.isoformat() if fund and fund.as_of else None,
                "updated_at": fund.updated_at.isoformat() if fund else None,
                "holdings": fund.holdings if fund else 0,
                "exposures": exposures,
            }
        )
    return items


@api_view(["GET"])
@permission_classes([Anyone])  # données publiques, aussi pour Charts en démo (visiteurs) : core/member_routes.json
@throttle_classes(OPEN_THROTTLES)
def funds(request):
    """GET /api/funds/ : indices connus (MSCI World, S&P 500…), leurs noms et tickers, et leurs parts par pays et secteur."""
    return JsonResponse({"funds": funds_view()})


@api_view(["POST"])
@permission_classes([SignedIn])
def refresh(request):
    """
    POST /api/funds/refresh/ : relit la composition de chaque indice chez iShares (au plus une fois toutes les 10 minutes
    par indice), puis renvoie la même chose que GET, avec `error` (funds_unreachable, funds_invalid ou '') et `errors`
    par indice. Communes à tous : rien du compte.
    """
    update = update_funds()
    return JsonResponse({"funds": funds_view(), "updated": update.updated, "errors": update.errors, "error": update.error})
