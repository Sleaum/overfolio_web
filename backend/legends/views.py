from django.http import JsonResponse
from rest_framework.decorators import api_view

from .board import portfolio
from .investors import INVESTORS
from .models import LegendCheck
from .update import reports_of, update_legends


@api_view(["GET"])  # accès complet (permission par défaut de l'API), comme le reste d'Explore > Allocation
def legends(request):
    """
    GET /api/legends/ : positions déclarées à la SEC par chaque investisseur légendaire et mouvements du trimestre
    ({"investors": [{"key", "name", "firm", "url", …legends/board.py}], "updated", "error"}). La SEC est interrogée au
    passage, au plus une fois par jour. `error` : dernière vérification manquée, les positions connues servent.
    Données publiques, communes à tous : rien du compte.
    """
    update_legends()
    investors = []
    for key, item in INVESTORS.items():
        reports = reports_of(key)
        if reports:
            url = f"https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK={item['cik']:010d}&type=13F-HR"
            investors.append({"key": key, "name": item["name"], "firm": item["firm"], "url": url, **portfolio(reports)})
    checks = list(LegendCheck.objects.all())
    updated = max((check.updated_at for check in checks if check.updated_at), default=None)
    error = next((check.error for check in checks if check.error), "")
    return JsonResponse({"investors": investors, "updated": updated.isoformat() if updated else None, "error": error})
