"""
Droits d'accès au site, calculés à chaque requête (rien n'est gardé dans la session).

Niveaux d'un compte :
  « none »    pas connecté, compte désactivé, ou bloqué (accounts.Access, status blocked) ;
  « member »  connecté, sans rien de plus : la page GoogleSheet seulement (brancher et vérifier sa feuille) ;
  « full »    propriétaire (OWNER_EMAILS du .env), accès gratuit valable (accounts.Access, status free,
              jusqu'à `until` inclus) ou abonnement Stripe payé (billing.Subscription : actif, en essai, ou paiement
              en échec que Stripe retente, jusqu'à la fin de la période payée) : tout le site.

Côté API, trois permissions :
  FullAccess  par défaut pour toute l'API (settings.REST_FRAMEWORK) : accès complet. Un membre reçoit
              402 `subscription_required`.
  SignedIn    posée vue par vue sur ce dont la page GoogleSheet a besoin (configuration, onglets, synchronisation,
              table brute, sélecteur de Google, profil, devises) : membre ou complet.
  Anyone      posée vue par vue sur des lectures sans rien d'un compte (feuilles de démo aux données fictives, cours des
              ETF, composition des indices) : même sans session, pour la page Demo et Charts en démo. Toujours avec
              OPEN_THROTTLES (core/throttles.py), et jamais sur une vue qui lit ou écrit les données d'un compte.
Ce qui n'est pas explicitement ouvert aux membres ou à tous leur est donc fermé.

Les exceptions se gèrent avec `manage.py access` (accounts/management/commands/access.py) et sont gardées en base :
une décision prend effet à la requête suivante, sans redémarrer, même pour une session déjà ouverte.

  OWNER_EMAILS  adresses du ou des propriétaires, séparées par des virgules (majuscules ignorées) : accès complet,
                jamais bloquées.
  OPEN_SIGNUP   True : tout compte Google (adresse vérifiée, non bloqué) peut se connecter et devient membre.
                False (défaut) : seuls le propriétaire et les comptes avec un accès complet ou une décision en attente.
                À passer à True quand l'abonnement est en place.
  SUBSCRIPTION_REQUIRED  True (défaut) : l'accès complet demande un abonnement payé (ou un accès gratuit).
                False : tout compte connecté et non bloqué a l'accès complet, comme un abonné. Le code Stripe reste en
                place (page /abonnement, webhook) ; remettre True rétablit l'abonnement sans autre changement.
"""
import os

from django.conf import settings
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException, NotAuthenticated, PermissionDenied
from rest_framework.permissions import BasePermission

NONE = "none"
MEMBER = "member"
FULL = "full"


def open_signup() -> bool:
    return os.getenv("OPEN_SIGNUP", "False").strip().lower() in ("1", "true", "yes", "on")


def subscription_required() -> bool:
    """SUBSCRIPTION_REQUIRED du .env : False rend l'accès complet à tout compte connecté (abonnement facultatif)."""
    return os.getenv("SUBSCRIPTION_REQUIRED", "True").strip().lower() not in ("0", "false", "no", "off")


def owner_emails() -> set[str]:
    return {email.strip().lower() for email in os.getenv("OWNER_EMAILS", "").split(",") if email.strip() and email.strip() != "*"}


def contact_email() -> str:
    """
    Adresse du pied de page (« Signaler un bug », « Nous contacter ») : CONTACT_EMAIL du .env, sinon la première
    adresse de OWNER_EMAILS ; '' sans adresse valable (les liens sont alors cachés). Montrée à tous, connexion ou non.
    """
    from django.core.exceptions import ValidationError
    from django.core.validators import validate_email

    for value in [os.getenv("CONTACT_EMAIL", "")] + os.getenv("OWNER_EMAILS", "").split(","):
        value = value.strip()
        try:
            validate_email(value)
        except ValidationError:
            continue
        return value
    return ""


# Pages légales (/legal, /privacy, /terms) : variables du .env, jamais dans le dépôt. Montrées à tous.
LEGAL_VARIABLES = {
    "name": "LEGAL_NAME",
    "status": "LEGAL_STATUS",
    "address": "LEGAL_ADDRESS",
    "director": "LEGAL_DIRECTOR",
    "host": "LEGAL_HOST",
    "mediator": "LEGAL_MEDIATOR",
}


def legal_info() -> dict[str, str]:
    """Éditeur, hébergeur et médiateur des pages légales ; '' pour une variable vide (la page dit « à compléter »)."""
    return {key: os.getenv(variable, "").strip() for key, variable in LEGAL_VARIABLES.items()}


def user_email(user) -> str:
    account = getattr(user, "google_account", None)
    return ((account.email if account else "") or getattr(user, "email", "") or "").strip().lower()


def _override(user):
    from accounts.models import Access  # import différé : core ne dépend pas des modèles au chargement

    return Access.objects.filter(user=user).first()


def _paid_subscription(user) -> bool:
    from billing.models import Subscription  # écrite seulement par le webhook Stripe (billing/webhooks.py)

    row = Subscription.objects.filter(user=user).first()
    return bool(row and row.is_paid())


def _free_until_ok(access, today) -> bool:
    return access.until is None or access.until >= today


def level_of(user, today=None) -> str:
    """Niveau d'accès du compte `user` : NONE, MEMBER ou FULL."""
    if user is None or not user.is_authenticated or not user.is_active:
        return NONE
    email = user_email(user)
    if email and email in owner_emails():
        return FULL  # le propriétaire n'est jamais bloqué
    access = _override(user)
    if access is not None and access.status == access.BLOCKED:
        return NONE
    if getattr(settings, "ACCESS_EVERYONE_FOR_TESTS", False):
        return FULL  # tests seulement (core/test_runner.py)
    if not subscription_required():
        return FULL  # SUBSCRIPTION_REQUIRED=False : tout compte connecté, comme un abonné
    if access is not None and access.status == access.FREE and _free_until_ok(access, today or timezone.localdate()):
        return FULL
    if _paid_subscription(user):
        return FULL
    return MEMBER


def is_blocked(user) -> bool:
    access = _override(user) if user is not None and user.is_authenticated else None
    return bool(access and access.status == access.BLOCKED and user_email(user) not in owner_emails())


def sign_in_refusal(user, email: str, today=None) -> str:
    """
    Raison de refuser la connexion (code d'erreur), ou '' si elle est permise. `user` : le compte déjà connu pour ce
    compte Google (None à la première connexion) ; `email` : l'adresse vérifiée par Google.
    """
    from accounts.models import Access

    email = (email or "").strip().lower()
    if email in owner_emails():
        return ""
    if user is not None:
        if not user.is_active:
            return "account_disabled"
        if is_blocked(user):
            return "account_blocked"
        if level_of(user, today) == FULL:
            return ""
    pending = Access.objects.filter(user__isnull=True, email=email).first() if email else None
    if pending is not None and (user is None or _override(user) is None):  # décision en attente de ce compte
        if pending.status == pending.BLOCKED:
            return "account_blocked"
        if _free_until_ok(pending, today or timezone.localdate()):
            return ""
    if open_signup() or getattr(settings, "ACCESS_EVERYONE_FOR_TESTS", False):
        return ""  # inscription ouverte : le compte sera membre (GoogleSheet seulement) tant qu'il n'a pas plus
    return "email_not_allowed"


def claim_pending_access(user, origin="login") -> None:
    """Rattache au compte la décision qui l'attendait sous son adresse (accès gratuit ou blocage)."""
    from accounts.models import Access, AccessLog

    email = user_email(user)
    if not email or _override(user) is not None:
        return
    pending = Access.objects.filter(user__isnull=True, email=email).first()
    if pending is None:
        return
    pending.user = user
    pending.save(update_fields=["user", "updated_at"])
    AccessLog.objects.create(user=user, email=email, action=AccessLog.CLAIM, origin=origin, note=pending.get_status_display())


class LoginRequired(NotAuthenticated):
    default_detail = "Connecte-toi d'abord."
    default_code = "login_required"


class EmailNotAllowed(PermissionDenied):
    default_detail = "Cette adresse n'est pas autorisée sur ce site."
    default_code = "email_not_allowed"


class AccountBlocked(PermissionDenied):
    default_detail = "Ce compte est bloqué."
    default_code = "account_blocked"


class SubscriptionRequired(APIException):
    status_code = status.HTTP_402_PAYMENT_REQUIRED
    default_detail = "Réservé aux abonnés."
    default_code = "subscription_required"


def _check(request, needed: str) -> bool:
    user = getattr(request, "user", None)
    if user is None or not user.is_authenticated:
        raise LoginRequired()
    level = level_of(user)
    if level == FULL or (needed == MEMBER and level == MEMBER):
        return True
    if level == MEMBER:
        raise SubscriptionRequired()
    if is_blocked(user):
        raise AccountBlocked()
    raise EmailNotAllowed()


class FullAccess(BasePermission):
    """Permission par défaut de l'API (settings.REST_FRAMEWORK) : compte connecté avec un accès complet."""

    def has_permission(self, request, view):
        return _check(request, FULL)


class SignedIn(BasePermission):
    """Ouvre une vue aux membres : ce dont la page GoogleSheet a besoin (posée vue par vue)."""

    def has_permission(self, request, view):
        return _check(request, MEMBER)


class Anyone(BasePermission):
    """Ouvre une lecture à tous, même sans session : données fictives ou publiques seulement (core/member_routes.json)."""

    def has_permission(self, request, view):
        return True


class OwnerRequired(PermissionDenied):
    default_detail = "Réservé au propriétaire du site."
    default_code = "owner_required"


def is_owner(user) -> bool:
    """Vrai pour un compte connecté et actif dont l'adresse est dans OWNER_EMAILS."""
    if user is None or not user.is_authenticated or not user.is_active:
        return False
    email = user_email(user)
    return bool(email and email in owner_emails())


class OwnerOnly(BasePermission):
    """
    Page Admin (ownerpanel, /api/owner/) : propriétaire seulement. Sans session 401 `login_required`, tout autre compte
    403 `owner_required`. Ne dépend pas de ACCESS_EVERYONE_FOR_TESTS : fermée même en test.
    """

    def has_permission(self, request, view):
        user = getattr(request, "user", None)
        if user is None or not user.is_authenticated:
            raise LoginRequired()
        if not is_owner(user):
            raise OwnerRequired()
        return True


class SignedInForRawTable(BasePermission):
    """
    GET /api/data/<onglet>/ : la table brute (?values=raw, page GoogleSheet) est ouverte aux membres ;
    les lignes lues et calculées pour les graphiques (par défaut) demandent un accès complet.
    """

    def has_permission(self, request, view):
        raw = (request.GET.get("values") or "").strip().lower() == "raw"
        return _check(request, MEMBER if raw else FULL)
