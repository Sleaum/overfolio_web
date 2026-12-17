from django.db import models

HIDDEN_CHARTS = "hidden_charts"
MAX_HIDDEN = 200  # identifiants de graphiques masqués gardés au plus
MAX_ID_LENGTH = 80


class SiteSetting(models.Model):
    """
    Réglage de tout le site, choisi par le propriétaire sur ses pages Admin. Une ligne par réglage (`key`), valeur en
    JSON. Aujourd'hui : `hidden_charts`, les éléments masqués pour tous (rubrique « Visibility » du site).
    """

    key = models.CharField(max_length=60, unique=True)
    value = models.JSONField(default=list)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "réglage du site"
        verbose_name_plural = "réglages du site"

    def __str__(self):
        return self.key


def hidden_charts() -> list:
    """Identifiants des graphiques masqués pour tous (frontend/src/lib/chartCatalog.js), triés."""
    row = SiteSetting.objects.filter(key=HIDDEN_CHARTS).first()
    value = row.value if row else []
    return sorted({item for item in value if isinstance(item, str)}) if isinstance(value, list) else []


def set_hidden_charts(ids) -> list:
    """Enregistre la liste (dédoublonnée, triée) ; lève ValueError si elle n'est pas une liste d'identifiants courts."""
    if not isinstance(ids, list) or len(ids) > MAX_HIDDEN:
        raise ValueError("liste attendue")
    clean = set()
    for item in ids:
        if not isinstance(item, str) or not item.strip() or len(item) > MAX_ID_LENGTH:
            raise ValueError("identifiant invalide")
        clean.add(item.strip())
    value = sorted(clean)
    SiteSetting.objects.update_or_create(key=HIDDEN_CHARTS, defaults={"value": value})
    return value
