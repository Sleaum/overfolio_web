"""
Cours des ETF de comparaison de la page Performance, lus chez Yahoo Finance (graphique « chart », sans clé :
https://query1.finance.yahoo.com/v8/finance/chart/<symbole>). Cours de clôture ajusté : dividendes réinvestis, comme
dans un ETF capitalisant, pour comparer avec ta performance TWR.

- Symbole sans cours en base, ou dernier cours vieux de plus de RECENT_DAYS jours : tout l'historique (range=max).
- Sinon : les 3 derniers mois, seuls les jours manquants sont ajoutés (et le dernier jour, encore mouvant, remplacé).
Une vérification au plus par heure et par symbole (cache), sauf force=True. Une erreur (réseau, réponse illisible) ne
lève jamais : elle est renvoyée dans le résultat, et les cours déjà en base restent utilisables.
Le téléchargement peut être coupé par le réglage BENCHMARKS_FETCH (False dans les tests : core/test_runner.py).

Yahoo Finance n'est pas une API officielle : si l'adresse change, seule FETCH_URL et parse_chart sont à revoir.

Même source pour la variation du jour des placements de portfolio (fetch_quote, parse_quote : wealth/day_changes.py).
"""
import datetime
import logging
from dataclasses import dataclass, field

import requests
from django.conf import settings
from django.core.cache import cache
from django.db.models import Max

from .models import BenchmarkPrice

logger = logging.getLogger(__name__)

# ETF de comparaison proposés : identifiant stable (site, URL, profil) -> symbole Yahoo et nom affiché.
# ETF UCITS capitalisants, cotés à Londres en dollars (Paris en euros pour le CAC 40) ; la devise lue chez Yahoo est
# gardée avec chaque cours et le site convertit dans la devise d'affichage avec les taux BCE.
BENCHMARKS = {
    "sp500": {"symbol": "CSPX.L", "name": "iShares Core S&P 500 (CSPX)"},
    "msciWorld": {"symbol": "IWDA.L", "name": "iShares Core MSCI World (IWDA)"},
    "nasdaq100": {"symbol": "CNDX.L", "name": "iShares Nasdaq 100 (CNDX)"},
    "acwi": {"symbol": "SSAC.L", "name": "iShares MSCI ACWI (SSAC)"},
    "cac40": {"symbol": "C40.PA", "name": "Amundi CAC 40 (C40)"},
}

FETCH_URL = "https://query1.finance.yahoo.com/v8/finance/chart/{symbol}"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; Overfolio)", "Accept": "application/json"}
TIMEOUT = 20
QUOTE_TIMEOUT = 8  # variation du jour : lue pendant la synchronisation, qui ne doit pas trop attendre
RECENT_DAYS = 60  # au-delà, 3 mois ne suffisent plus : tout l'historique
CHECK_EVERY = 3600  # secondes


@dataclass
class Update:
    added: dict = field(default_factory=dict)  # symbole -> cours ajoutés
    errors: dict = field(default_factory=dict)  # symbole -> benchmarks_unreachable | benchmarks_invalid

    @property
    def error(self):
        """Un code pour le site : injoignable si un symbole l'était, sinon illisible, sinon ''."""
        codes = set(self.errors.values())
        return "benchmarks_unreachable" if "benchmarks_unreachable" in codes else next(iter(codes), "")


def parse_chart(payload: dict):
    """Réponse « chart » de Yahoo -> (devise, [(date, cours ajusté)]). Jours sans cours ignorés. Lève si inattendue."""
    result = payload["chart"]["result"][0]
    meta = result["meta"]
    currency = str(meta["currency"])
    offset = int(meta.get("gmtoffset") or 0)  # date du jour de bourse sur place, pas à Greenwich
    stamps = result.get("timestamp") or []
    indicators = result["indicators"]
    adjusted = (indicators.get("adjclose") or [{}])[0].get("adjclose") or indicators["quote"][0]["close"]
    scale = 1.0
    if currency == "GBp":  # pence : en livres
        currency, scale = "GBP", 0.01
    rows = {}
    for stamp, close in zip(stamps, adjusted):
        if close is None or close <= 0:
            continue
        day = datetime.datetime.fromtimestamp(int(stamp) + offset, tz=datetime.timezone.utc).date()
        rows[day] = float(close) * scale  # deux cours le même jour (séance en cours) : le dernier
    if len(currency) != 3:
        raise ValueError("devise inattendue")
    return currency.upper(), sorted(rows.items())


def _fetch(symbol: str, full: bool) -> dict:
    params = {"interval": "1d", "range": "max" if full else "3mo", "events": "div,split"}
    response = requests.get(FETCH_URL.format(symbol=symbol), params=params, headers=HEADERS, timeout=TIMEOUT)
    response.raise_for_status()
    return response.json()


def latest_date(symbol: str):
    return BenchmarkPrice.objects.filter(symbol=symbol).aggregate(latest=Max("date"))["latest"]


def update_symbol(symbol: str, update: Update, force: bool = False, today: datetime.date | None = None):
    today = today or datetime.date.today()
    latest = latest_date(symbol)
    if not force:
        if latest is not None and latest >= today:
            return
        if not cache.add(f"benchmark-checked-{symbol}", 1, CHECK_EVERY):
            return
    full = latest is None or (today - latest).days > RECENT_DAYS
    try:
        payload = _fetch(symbol, full)
    except Exception as exc:  # réseau, réponse HTTP en erreur, JSON illisible
        logger.warning("Cours de %s injoignables : %s", symbol, exc.__class__.__name__)
        cache.delete(f"benchmark-checked-{symbol}")
        update.errors[symbol] = "benchmarks_unreachable"
        return
    try:
        currency, rows = parse_chart(payload)
    except Exception as exc:
        logger.warning("Cours de %s illisibles : %s", symbol, exc.__class__.__name__)
        update.errors[symbol] = "benchmarks_invalid"
        return
    if not full and latest is not None:
        rows = [(day, close) for day, close in rows if day >= latest]
        BenchmarkPrice.objects.filter(symbol=symbol, date__gte=latest).delete()  # dernier jour : cours encore mouvant
    before = BenchmarkPrice.objects.filter(symbol=symbol).count()
    BenchmarkPrice.objects.bulk_create(
        [BenchmarkPrice(symbol=symbol, date=day, close=close, currency=currency) for day, close in rows],
        ignore_conflicts=True,
        batch_size=2000,
    )
    update.added[symbol] = BenchmarkPrice.objects.filter(symbol=symbol).count() - before


def update_benchmarks(ids=None, force: bool = False, today: datetime.date | None = None) -> Update:
    """Ajoute les cours manquants des ETF `ids` (tous par défaut). Ne lève jamais : voir Update.error."""
    update = Update()
    if not getattr(settings, "BENCHMARKS_FETCH", True):
        return update
    for key in ids or BENCHMARKS:
        update_symbol(BENCHMARKS[key]["symbol"], update, force=force, today=today)
    return update


def parse_quote(payload: dict):
    """
    Réponse « chart » (range=5d, interval=1d) -> (devise, dernier cours, clôture de la séance d'avant, heure du dernier
    cours en UTC), comme la variation du jour de TradingView. Cours bruts (pas ajustés). Lève si inattendue.
    """
    result = payload["chart"]["result"][0]
    meta = result["meta"]
    currency = str(meta["currency"])
    offset = int(meta.get("gmtoffset") or 0)
    scale = 1.0
    if currency == "GBp":  # pence : en livres
        currency, scale = "GBP", 0.01
    if len(currency) != 3:
        raise ValueError("devise inattendue")
    closes = {}
    for stamp, close in zip(result.get("timestamp") or [], result["indicators"]["quote"][0]["close"]):
        if close is not None and close > 0:
            day = datetime.datetime.fromtimestamp(int(stamp) + offset, tz=datetime.timezone.utc).date()
            closes[day] = float(close)
    stamp = int(meta.get("regularMarketTime") or 0)
    price = meta.get("regularMarketPrice")
    if not stamp or not price or price <= 0:
        raise ValueError("pas de dernier cours")
    market_day = datetime.datetime.fromtimestamp(stamp + offset, tz=datetime.timezone.utc).date()
    earlier = [day for day in closes if day < market_day]
    previous = closes[max(earlier)] if earlier else meta.get("chartPreviousClose")
    if not previous or previous <= 0:
        raise ValueError("pas de clôture de la veille")
    market_time = datetime.datetime.fromtimestamp(stamp, tz=datetime.timezone.utc)
    return currency.upper(), float(price) * scale, float(previous) * scale, market_time


def fetch_quote(symbol: str) -> dict:
    """Réponse brute de Yahoo pour la variation du jour (5 derniers jours de bourse). Lève en cas d'erreur réseau."""
    params = {"interval": "1d", "range": "5d"}
    response = requests.get(FETCH_URL.format(symbol=symbol), params=params, headers=HEADERS, timeout=QUOTE_TIMEOUT)
    response.raise_for_status()
    return response.json()
