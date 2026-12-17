"""
Page Admin du propriétaire (page /owner du site) : lecture seule. Les droits se changent toujours avec
`manage.py access`, jamais d'ici. Seules écritures : les graphiques et les pages masqués pour tous (pages « Chart
visibility » et « Page visibility »).

  GET /api/owner/summary/   comptes par accès, abonnements par statut Stripe, sessions ouvertes, comptes actifs
                            (5 dernières minutes, 24 dernières heures), liens de surveillance (GRAFANA_URL, PROMETHEUS_URL).
  PUT /api/owner/charts/    {"hidden": [identifiants]} : graphiques masqués pour tous (frontend/src/lib/chartCatalog.js) ;
                            renvoie {"hidden"}. Tout le site les lit dans GET /api/auth/me/ (hidden_charts).
  PUT /api/owner/pages/     {"hidden": [identifiants]} : pages de Simulation, Models et Resources masquées pour tous
                            (frontend/src/lib/hiddenPages.js) ; renvoie {"hidden"}. Lues dans /api/auth/me/ (hidden_pages).
  GET /api/owner/accounts/  comptes, page par page : ?q= (recherche dans l'adresse), ?sort= (email, created, last_seen,
                            précédé de « - » pour l'ordre inverse), ?page=, ?page_size= (1 à 100).

Propriétaire seulement (core/access.py, OwnerOnly) : 401 login_required sans session, 403 owner_required sinon.
Limites de requêtes habituelles de l'API. Aucun identifiant Stripe renvoyé, rien d'écrit dans les journaux.
"""
import math
import os
from datetime import timedelta
from urllib.parse import urlsplit

from django.contrib.auth import get_user_model
from django.contrib.sessions.models import Session
from django.db.models import Count, F
from django.http import JsonResponse
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes

from accounts.models import Access
from billing.models import Subscription
from core.access import OwnerOnly, owner_emails, subscription_required
from core.errors import error_response

from .models import HIDDEN_CHARTS, HIDDEN_PAGES, set_hidden_ids

# Accès d'un compte, dans l'ordre où la page les affiche
OWNER, FREE, SUBSCRIBER, MEMBER, BLOCKED, DISABLED = "owner", "free", "subscriber", "member", "blocked", "disabled"
ACCESS_KINDS = (OWNER, FREE, SUBSCRIBER, MEMBER, BLOCKED, DISABLED)

ACTIVE_NOW = timedelta(minutes=5)
ACTIVE_TODAY = timedelta(hours=24)

SORTS = {"email": "google_account__email", "created": "date_joined", "last_seen": "google_account__last_seen"}
DEFAULT_SORT = "email"
DEFAULT_PAGE_SIZE = 25
MAX_PAGE_SIZE = 100


def _iso(value):
    return value.isoformat() if value else None


def _email(user) -> str:
    return (user.google_account.email or "").strip().lower()


def _related(user, name):
    """Ligne liée en un-à-un (access_override, subscription), ou None : déjà chargée par select_related."""
    try:
        return getattr(user, name)
    except (Access.DoesNotExist, Subscription.DoesNotExist):
        return None


def access_kind(user, owners, today, now) -> str:
    """Accès du compte, avec les mêmes règles que core/access.py (level_of), en plus précis."""
    if not user.is_active:
        return DISABLED
    if _email(user) in owners:
        return OWNER  # jamais bloqué
    access = _related(user, "access_override")
    if access is not None and access.status == Access.BLOCKED:
        return BLOCKED
    if access is not None and access.status == Access.FREE and (access.until is None or access.until >= today):
        return FREE
    subscription = _related(user, "subscription")
    if subscription is not None and subscription.is_paid(now):
        return SUBSCRIBER
    if not subscription_required():
        return FREE  # SUBSCRIPTION_REQUIRED=False : accès complet sans abonnement
    return MEMBER


def _accounts():
    return (
        get_user_model()
        .objects.filter(google_account__isnull=False)
        .select_related("google_account", "access_override", "subscription")
    )


def _signed_in_sessions(now) -> int:
    """Sessions encore valables avec un compte connecté (une session ouverte pour aller chez Google ne compte pas)."""
    sessions = Session.objects.filter(expire_date__gt=now).only("session_key", "session_data", "expire_date")
    return sum(1 for session in sessions.iterator() if "_auth_user_id" in session.get_decoded())


def _http_url(name: str):
    """Adresse http(s) d'une variable du .env, ou None (vide ou autre schéma : jamais de javascript:…)."""
    value = os.getenv(name, "").strip()
    parts = urlsplit(value)
    return value if parts.scheme in ("http", "https") and parts.netloc else None


def monitoring_links():
    """Liens de surveillance : Grafana (GRAFANA_URL) ; Prometheus (PROMETHEUS_URL) seulement si Grafana est réglé."""
    grafana = _http_url("GRAFANA_URL")
    return {"grafana": grafana, "prometheus": _http_url("PROMETHEUS_URL") if grafana else None}


@api_view(["GET"])
@permission_classes([OwnerOnly])
def summary(request):
    now, today, owners = timezone.now(), timezone.localdate(), owner_emails()
    by_access = dict.fromkeys(ACCESS_KINDS, 0)
    for user in _accounts():
        by_access[access_kind(user, owners, today, now)] += 1
    statuses = (
        Subscription.objects.exclude(status="").values("status").annotate(count=Count("pk")).order_by("status")
    )
    seen = get_user_model().objects.filter(google_account__isnull=False)
    return JsonResponse(
        {
            "accounts": sum(by_access.values()),
            "by_access": by_access,
            "subscriptions": {row["status"]: row["count"] for row in statuses},
            "sessions": _signed_in_sessions(now),
            "active_5_min": seen.filter(google_account__last_seen__gte=now - ACTIVE_NOW).count(),
            "active_24_h": seen.filter(google_account__last_seen__gte=now - ACTIVE_TODAY).count(),
            "monitoring": monitoring_links(),
            "generated_at": _iso(now),
        }
    )


def _positive_int(value, default):
    if value in (None, ""):
        return default
    try:
        number = int(value)
    except (TypeError, ValueError):
        return None
    return number if number >= 1 else None


def _account_view(user, owners, today, now):
    account = user.google_account
    access = _related(user, "access_override")
    subscription = _related(user, "subscription")
    return {
        "email": account.email,
        "name": account.name,
        "access": access_kind(user, owners, today, now),
        "free_until": access.until.isoformat() if access and access.status == Access.FREE and access.until else None,
        "subscription": (
            {
                "status": subscription.status,
                "current_period_end": _iso(subscription.current_period_end),
                "cancel_at_period_end": subscription.cancel_at_period_end,
            }
            if subscription and subscription.status
            else None
        ),
        "created_at": _iso(user.date_joined),
        "last_seen": _iso(account.last_seen),
    }


@api_view(["GET"])
@permission_classes([OwnerOnly])
def accounts(request):
    sort = (request.GET.get("sort") or DEFAULT_SORT).strip()
    field = SORTS.get(sort.removeprefix("-"))
    if field is None:
        return error_response(
            "Tri non valable.", "invalid_sort", 400, {"sort": sort, "allowed": ", ".join(SORTS)}
        )
    page = _positive_int(request.GET.get("page"), 1)
    page_size = _positive_int(request.GET.get("page_size"), DEFAULT_PAGE_SIZE)
    if page is None or page_size is None or page_size > MAX_PAGE_SIZE:
        return error_response("Page non valable.", "invalid_page", 400, {"max": MAX_PAGE_SIZE})

    rows = _accounts()
    query = (request.GET.get("q") or "").strip()
    if query:
        rows = rows.filter(google_account__email__icontains=query)
    descending = sort.startswith("-")
    order = F(field).desc(nulls_last=True) if descending else F(field).asc(nulls_last=True)
    rows = rows.order_by(order, "pk")

    count = rows.count()
    pages = max(1, math.ceil(count / page_size))
    page = min(page, pages)  # page au-delà de la dernière : la dernière
    start = (page - 1) * page_size
    now, today, owners = timezone.now(), timezone.localdate(), owner_emails()
    return JsonResponse(
        {
            "count": count,
            "page": page,
            "pages": pages,
            "page_size": page_size,
            "sort": sort,
            "results": [_account_view(user, owners, today, now) for user in rows[start : start + page_size]],
        }
    )


def _save_hidden(request, key):
    """Enregistre la liste {"hidden": [...]} sous ce réglage ; 400 invalid_hidden_list si elle ne convient pas."""
    body = request.data if isinstance(request.data, dict) else {}
    try:
        hidden = set_hidden_ids(key, body.get("hidden"))
    except ValueError:
        return error_response("Liste invalide.", "invalid_hidden_list", 400)
    return JsonResponse({"hidden": hidden})


@api_view(["PUT"])
@permission_classes([OwnerOnly])
def charts(request):
    """PUT /api/owner/charts/ : graphiques masqués pour tous."""
    return _save_hidden(request, HIDDEN_CHARTS)


@api_view(["PUT"])
@permission_classes([OwnerOnly])
def pages(request):
    """PUT /api/owner/pages/ : pages de Simulation, Models et Resources masquées pour tous."""
    return _save_hidden(request, HIDDEN_PAGES)
