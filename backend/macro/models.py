from django.db import models


class MacroPoint(models.Model):
    """
    Une valeur d'un indicateur public pour une zone et une période (macro/sources.py). Commune à tous les comptes :
    rien n'y vient d'une feuille. `period` : premier jour du mois, du trimestre ou de l'année ; `value` telle que la
    source la publie (taux et variations en points de pourcentage, indices en points).
    """

    series = models.CharField(max_length=40)
    area = models.CharField(max_length=8)
    period = models.DateField()
    value = models.FloatField()

    class Meta:
        constraints = [models.UniqueConstraint(fields=["series", "area", "period"], name="macro_point_unique")]
        indexes = [models.Index(fields=["series", "area", "period"])]

    def __str__(self):
        return f"{self.series} {self.area} {self.period} {self.value}"


class MacroFetch(models.Model):
    """
    Dernière lecture d'une requête de macro/sources.py (JOBS) : quand on l'a tentée, quand elle a réussi, et le code
    d'erreur de la dernière tentative (vide si elle a réussi). Sert à ne pas interroger la source plus d'une fois par
    jour (une fois par heure après un échec).
    """

    job = models.CharField(max_length=40, primary_key=True)
    checked_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(null=True, blank=True)
    error = models.CharField(max_length=40, blank=True, default="")

    def __str__(self):
        return f"{self.job} {self.updated_at} {self.error}"
