"""
Actifs de « Patrimoine par devise » (page Flow) : combien de bitcoins, d'onces d'or, de tonnes de maïs, de Big Mac ou
de barils ton patrimoine permet d'acheter. Le site divise ton patrimoine par ces prix : le serveur ne sait rien de la
feuille ici, ces cours sont publics et communs à tous.

Cours de Yahoo Finance (benchmarks/yahoo.py : même table, même pause, mêmes règles), sauf le Big Mac
(benchmarks/bigmac.py). L'or, le maïs et le Brent sont des contrats à terme, à l'échéance la plus proche.
"""
import datetime

from .bigmac import symbol_of, update_big_mac
from .models import BenchmarkPrice
from .yahoo import Update, enabled, update_symbol

BUSHELS_PER_TONNE = 39.36825  # maïs : boisseau de 56 livres

# Identifiant stable (site, URL, profil) -> symbole Yahoo ('' : Big Mac) et nombre d'unités cotées dans une unité du
# site (`units` : le maïs est coté au boisseau, le site compte en tonnes)
ASSETS = {
    "bitcoin": {"symbol": "BTC-USD", "units": 1},
    "gold": {"symbol": "GC=F", "units": 1},  # once
    "corn": {"symbol": "ZC=F", "units": BUSHELS_PER_TONNE},  # tonne
    "bigmac": {"symbol": "", "units": 1},
    "brent": {"symbol": "BZ=F", "units": 1},  # baril
}

LOOKBACK_DAYS = 10  # avant `since` : le cours du premier relevé, même un lundi ou après un jour férié
BIG_MAC_LOOKBACK_DAYS = 400  # Big Mac : deux éditions par an


def update_assets(ids=None, force: bool = False, today: datetime.date | None = None) -> Update:
    """Relit les cours manquants des actifs `ids` (tous par défaut). Ne lève jamais : voir Update.error."""
    update = Update()
    if not enabled():
        return update
    for key in ids or ASSETS:
        symbol = ASSETS[key]["symbol"]
        if symbol:
            update_symbol(symbol, update, force=force, today=today)
        else:
            update_big_mac(update, force=force, today=today)
    return update


def asset_points(key: str, currency: str, book, since: datetime.date | None = None) -> list:
    """
    Prix d'une unité de l'actif `key` dans `currency`, [[jour, prix]] du plus ancien au plus récent (taux BCE du jour ;
    jour sans taux : écarté). Big Mac : le prix du pays de la devise, sinon celui de la zone euro, converti.
    """
    symbol, units = ASSETS[key]["symbol"], ASSETS[key]["units"]
    days = LOOKBACK_DAYS
    if not symbol:
        days = BIG_MAC_LOOKBACK_DAYS
        own = symbol_of(currency)
        symbol = own if BenchmarkPrice.objects.filter(symbol=own).exists() else symbol_of("EUR")
    prices = BenchmarkPrice.objects.filter(symbol=symbol).order_by("date")
    if since is not None:
        prices = prices.filter(date__gte=since - datetime.timedelta(days=days))
    points = []
    for day, close, native in prices.values_list("date", "close", "currency"):
        if native == currency:
            price = close
        else:
            source, target = book.rate(native, day), book.rate(currency, day)
            if not source or not target:
                continue
            price = close / source * target
        points.append([day.isoformat(), float(f"{price * units:.8g}")])
    return points
