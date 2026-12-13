from django.db import models


class Fund(models.Model):
    """
    Un indice suivi par des ETF (MSCI World, S&P 500…), tel que la composition d'un ETF iShares qui le réplique le
    donne (funds/ishares.py). Données publiques, communes à tout le site : aucune ligne n'appartient à un compte.
    """

    key = models.CharField(max_length=40, unique=True)  # identifiant du catalogue (funds/catalog.py)
    source = models.CharField(max_length=200, blank=True, default="")  # ETF lu, tel que son fichier le nomme
    as_of = models.DateField(null=True, blank=True)  # date de la composition, selon l'émetteur
    holdings = models.PositiveIntegerField(default=0)  # lignes d'actions lues
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "composition d'un ETF"
        verbose_name_plural = "compositions des ETF"

    def __str__(self):
        return f"{self.key} ({self.as_of})"


class FundExposure(models.Model):
    """Part d'un pays (`area`) ou d'un secteur (`sector`) dans un indice, actions seulement (liquidités écartées)."""

    AREA = "area"
    SECTOR = "sector"

    fund = models.ForeignKey(Fund, on_delete=models.CASCADE, related_name="exposures")
    dimension = models.CharField(max_length=10)
    name = models.CharField(max_length=120)  # tel que l'émetteur l'écrit : « United States », « Information Technology »
    weight = models.FloatField()  # de 0 à 1 ; la somme d'une dimension vaut 1

    class Meta:
        verbose_name = "part d'un pays ou d'un secteur"
        verbose_name_plural = "parts des pays et des secteurs"
        constraints = [models.UniqueConstraint(fields=["fund", "dimension", "name"], name="uniq_fundexposure")]

    def __str__(self):
        return f"{self.fund.key} {self.dimension} {self.name} {self.weight:.4f}"
