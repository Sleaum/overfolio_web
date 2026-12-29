from django.db import models


class LegendReport(models.Model):
    """
    Positions déclarées à la SEC par un investisseur (legends/investors.py) à la fin d'un trimestre (`period`), toutes
    ses déclarations du trimestre réunies (rectificatives comprises). Données publiques, communes à tous les comptes.
    `lines` : [{"cusip", "issuer", "name", "tickers", "value" (dollars), "shares"}], une par titre.
    """

    investor = models.CharField(max_length=40)
    period = models.DateField()
    filed = models.DateField()
    accessions = models.JSONField(default=list)  # numéros des déclarations lues, pour ne pas les relire
    lines = models.JSONField(default=list)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["investor", "period"], name="legend_report_unique")]

    def __str__(self):
        return f"{self.investor} {self.period}"


class LegendCheck(models.Model):
    """
    Dernière vérification des déclarations d'un investisseur : quand elle a été tentée, quand elle a réussi, et le code
    d'erreur de la dernière tentative (vide si elle a réussi). Sert à ne pas interroger la SEC plus d'une fois par jour.
    """

    investor = models.CharField(max_length=40, primary_key=True)
    checked_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(null=True, blank=True)
    error = models.CharField(max_length=40, blank=True, default="")

    def __str__(self):
        return f"{self.investor} {self.updated_at} {self.error}"
