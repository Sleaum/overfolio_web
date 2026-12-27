"""
Feuilles de démo (page GoogleSheet > Demo, et Charts en mode démo) :

  GET /api/demo/                         -> {profiles: [résumé de chaque profil (profiles.summary)]}
  GET /api/demo/<profil>/data/<onglet>/  -> même réponse que GET /api/data/<onglet>/, sur la feuille du profil

Ouvertes à tous, même sans compte (core/access.py, Anyone) : la démo montre Charts avant de se connecter, mais
seulement sur ces données fictives. Lecture seule : rien ici n'écrit dans la feuille ou la configuration d'un compte.
"""
from django.http import JsonResponse
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes, throttle_classes

from core.access import Anyone
from core.errors import error_response
from core.throttles import OPEN_THROTTLES
from wealth.views import table_response

from .profiles import PROFILES, find_profile, summary
from .services import demo_owner


@api_view(["GET"])
@permission_classes([Anyone])
@throttle_classes(OPEN_THROTTLES)
def profile_list(request):
    today = timezone.localdate()
    return JsonResponse({"profiles": [summary(profile, today) for profile in PROFILES]})


@api_view(["GET"])
@permission_classes([Anyone])
@throttle_classes(OPEN_THROTTLES)
def table_detail(request, profile, name):
    found = find_profile(profile)
    if found is None:
        return error_response("Profil de démo inconnu.", "demo_not_found", 404, {"profile": profile})
    return table_response(request, demo_owner(found), name)
