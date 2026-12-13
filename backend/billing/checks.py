"""
Contrôles de la configuration Stripe, lancés par `manage.py check` et `migrate` (donc au démarrage du backend).
Ils ne contactent pas Stripe : pour vérifier les clés, le prix, le webhook et le portail, `manage.py billing_check`.
"""
import os

from django.core.checks import Warning, register

from core.access import open_signup, subscription_required

from . import config

STRIPE_VARIABLES = ("STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "STRIPE_PRICE_ID")


@register()
def stripe_settings(app_configs, **kwargs):
    present = [name for name in STRIPE_VARIABLES if os.getenv(name, "").strip()]
    messages = []
    if present and len(present) < len(STRIPE_VARIABLES):
        missing = ", ".join(name for name in STRIPE_VARIABLES if name not in present)
        messages.append(
            Warning(
                f"Réglages Stripe incomplets : il manque {missing}. L'abonnement reste indisponible.",
                hint="Les trois variables STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET et STRIPE_PRICE_ID vont ensemble "
                "(voir « Abonnement Stripe » dans le README).",
                id="overfolio.W003",
            )
        )
    if open_signup() and subscription_required() and not config.is_configured():
        messages.append(
            Warning(
                "OPEN_SIGNUP=True sans abonnement Stripe configuré : les nouveaux comptes deviennent membres sans "
                "pouvoir s'abonner.",
                hint="Renseigne les trois variables STRIPE_*, ou remets OPEN_SIGNUP=False en attendant.",
                id="overfolio.W002",
            )
        )
    return messages
