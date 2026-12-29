import math

from django.db import models


class BenchmarkPrice(models.Model):
    """
    Cours de clôture ajusté (dividendes réinvestis) d'un ETF de comparaison, un jour de bourse, dans la devise de
    cotation de l'ETF (`currency`). Données publiques, communes à tout le site : aucune ligne n'appartient à un compte.
    """

    symbol = models.CharField(max_length=20)
    date = models.DateField()
    close = models.FloatField()
    currency = models.CharField(max_length=3)

    class Meta:
        verbose_name = "cours d'un ETF de comparaison"
        verbose_name_plural = "cours des ETF de comparaison"
        constraints = [models.UniqueConstraint(fields=["symbol", "date"], name="uniq_benchmarkprice_symbol_date")]
        indexes = [models.Index(fields=["symbol", "date"], name="benchmark_symbol_date")]

    def __str__(self):
        return f"{self.symbol} {self.date} {self.close} {self.currency}"


class DayQuote(models.Model):
    """
    Dernier cours et clôture de la veille d'un symbole Yahoo Finance (action, ETF, crypto…), relus à chaque
    synchronisation de portfolio (wealth/day_changes.py) : variation du jour « 1 jour » de Snapshot, comme sur
    TradingView (clôture de la veille -> dernier cours, dans la devise de cotation). Données publiques, communes à tout
    le site : une ligne par symbole, remplacée à chaque lecture.
    """

    symbol = models.CharField(max_length=30, unique=True)
    currency = models.CharField(max_length=3)
    price = models.FloatField()  # dernier cours (séance en cours, ou dernière clôture)
    previous_close = models.FloatField()  # clôture de la séance d'avant
    market_time = models.DateTimeField()  # heure du dernier cours
    fetched_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "variation du jour d'un symbole"
        verbose_name_plural = "variations du jour"

    @property
    def change_pct(self) -> float:
        return (self.price / self.previous_close - 1) * 100

    def __str__(self):
        return f"{self.symbol} {self.price} {self.currency} ({self.change_pct:+.2f} %)"


class SymbolDays(models.Model):
    """
    Plus bas et plus haut cours de chaque jour d'un symbole Yahoo Finance, depuis `since` (wealth/price_ranges.py, page
    Taxes : fourchette du prix d'une vente). Données publiques, communes à tout le site : une ligne par symbole.
    """

    symbol = models.CharField(max_length=30, unique=True)
    currency = models.CharField(max_length=3)
    since = models.DateField()  # premier jour demandé (le titre peut n'être coté que plus tard)
    days = models.JSONField(default=list)  # [["2026-11-03", plus bas, plus haut], …], du plus ancien au plus récent
    fetched_at = models.DateTimeField()

    class Meta:
        verbose_name = "cours extrêmes d'un symbole"
        verbose_name_plural = "cours extrêmes"

    def __str__(self):
        return f"{self.symbol} depuis {self.since}"


class PriceTrend(models.Model):
    """
    Dernier cours d'un symbole Yahoo Finance, son cours moyen sur 290 jours (200 séances de bourse) et sa droite de régression sur
    20 ans, relus après une synchronisation de portfolio (wealth/trends.py) : page Volatility. Données publiques, communes à tout le
    site : une ligne par symbole, remplacée à chaque lecture.
    """

    symbol = models.CharField(max_length=30, unique=True)
    currency = models.CharField(max_length=3)
    price = models.FloatField()  # dernier cours
    # Moyenne des clôtures de la période ; vide : coté depuis trop peu de temps pour en avoir une
    average = models.FloatField(null=True, blank=True)
    # Droite de régression du logarithme des clôtures : sa valeur au dernier jour (un cours), l'écart-type des
    # logarithmes autour d'elle et le nombre d'années de cours utilisées (20 au plus) ; vides pour un cours qui ne bouge
    # pas. `years` vide avec une droite : droite d'avant, sur 290 jours, ignorée jusqu'à la prochaine lecture
    line = models.FloatField(null=True, blank=True)
    sigma = models.FloatField(null=True, blank=True)
    years = models.FloatField(null=True, blank=True)
    last_date = models.DateField()  # jour du dernier cours
    fetched_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "tendance d'un symbole"
        verbose_name_plural = "tendances"

    @property
    def gap_pct(self) -> float | None:
        return (self.price / self.average - 1) * 100 if self.average else None

    @property
    def gap_sigmas(self) -> float | None:
        """Écart à la droite de régression, en écarts-types."""
        return math.log(self.price / self.line) / self.sigma if self.sigma and self.years else None

    def __str__(self):
        return f"{self.symbol} {self.price} {self.currency} ({'trop récent' if self.gap_pct is None else f'{self.gap_pct:+.2f} % de sa moyenne'})"
