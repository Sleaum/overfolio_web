from django.apps import AppConfig


class FundsConfig(AppConfig):
    """Composition des ETF indiciels (pays, secteurs) : page Strategy. Données publiques, communes à tout le site."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "funds"
    verbose_name = "composition des ETF"
