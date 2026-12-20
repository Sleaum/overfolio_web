"""
Marchés de la rubrique Macro (page Markets) : indices boursiers, volatilité, or, pétrole et dollar, cours lus chez
Yahoo Finance avec la mécanique des ETF de comparaison (benchmarks/yahoo.py : tout l'historique la première fois,
puis les 3 derniers mois, au plus une fois par heure par symbole, pause d'une heure après un 429 ou un 403) et gardés
dans la même table (benchmarks_benchmarkprice). Coupé par MACRO_FETCH, comme le reste de la rubrique.

La page reçoit, pour chaque marché, les cours de clôture des 400 derniers jours (moyenne sur 200 jours, plus haut et
plus bas sur un an) et une clôture par semaine depuis 2000 (la dernière de chaque semaine : plus haut historique,
graphiques sur longue période), pour ne pas envoyer 25 ans de cours quotidiens.
"""
import datetime

from django.conf import settings

from benchmarks.models import BenchmarkPrice
from benchmarks.yahoo import Update as YahooUpdate
from benchmarks.yahoo import update_symbol

# Clé -> symbole Yahoo, sorte (actions, volatilité, matière première, devise) et zone (pour sa couleur sur la page)
MARKETS = {
    "sp500": {"symbol": "^GSPC", "kind": "equity", "zone": "US"},
    "eurostoxx50": {"symbol": "^STOXX50E", "kind": "equity", "zone": "EA"},
    "cac40": {"symbol": "^FCHI", "kind": "equity", "zone": "FR"},
    "shanghai": {"symbol": "000001.SS", "kind": "equity", "zone": "CN"},
    "set": {"symbol": "^SET.BK", "kind": "equity", "zone": "TH"},
    "vix": {"symbol": "^VIX", "kind": "volatility", "zone": "US"},
    "gold": {"symbol": "GC=F", "kind": "commodity", "zone": ""},
    "brent": {"symbol": "BZ=F", "kind": "commodity", "zone": ""},
    "dollar": {"symbol": "DX-Y.NYB", "kind": "currency", "zone": ""},
}

DAILY_DAYS = 400
WEEKLY_SINCE = datetime.date(2000, 1, 1)


def update_markets(force=False, today=None):
    """Relit les cours manquants de chaque marché ; renvoie le code d'erreur pour la page ('' si tout va bien)."""
    if not getattr(settings, "MACRO_FETCH", True):
        return ""
    update = YahooUpdate()
    for item in MARKETS.values():
        update_symbol(item["symbol"], update, force=force, today=today)
    return {"benchmarks_unreachable": "macro_unreachable", "benchmarks_invalid": "macro_invalid"}.get(update.error, "")


def weekly(rows):
    """[(jour, cours)] triés -> la dernière clôture de chaque semaine (ISO), [[AAAA-MM-JJ, cours]]."""
    out = {}
    for day, close in rows:
        out[day.isocalendar()[:2]] = [day.isoformat(), close]
    return list(out.values())


def market_series(today=None):
    """Pour chaque marché : sa clé, son symbole, sa sorte, sa zone, sa devise, ses cours quotidiens récents et hebdomadaires."""
    today = today or datetime.date.today()
    start = today - datetime.timedelta(days=DAILY_DAYS)
    out = []
    for key, item in MARKETS.items():
        rows = list(
            BenchmarkPrice.objects.filter(symbol=item["symbol"], date__gte=WEEKLY_SINCE).order_by("date").values_list("date", "close", "currency")
        )
        out.append(
            {
                "key": key,
                **item,
                "currency": rows[-1][2] if rows else "",
                "daily": [[day.isoformat(), close] for day, close, _ in rows if day >= start],
                "weekly": weekly([(day, close) for day, close, _ in rows]),
            }
        )
    return out
