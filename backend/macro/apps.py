from django.apps import AppConfig


class MacroConfig(AppConfig):
    """Indicateurs macroéconomiques de la rubrique Macro : données publiques (OCDE, BRI…), communes à tout le site."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "macro"
    verbose_name = "Indicateurs macroéconomiques"
