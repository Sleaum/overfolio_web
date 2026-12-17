from django.apps import AppConfig


class OwnerpanelConfig(AppConfig):
    """Page Admin du propriétaire : comptes, abonnements, activité (lecture seule), graphiques masqués (ownerpanel/views.py)."""

    name = "ownerpanel"
    verbose_name = "page Admin"
