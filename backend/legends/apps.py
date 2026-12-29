from django.apps import AppConfig


class LegendsConfig(AppConfig):
    """Investisseurs légendaires (Explore > Allocation > Legends) : déclarations publiques à la SEC, communes à tout le site."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "legends"
    verbose_name = "Investisseurs légendaires"
