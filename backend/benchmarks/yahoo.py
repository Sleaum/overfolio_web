"""
Cours des ETF de comparaison de la page Performance, lus chez Yahoo Finance (graphique « chart », sans clé :
https://query1.finance.yahoo.com/v8/finance/chart/<symbole>). Cours de clôture ajusté : dividendes réinvestis, comme
dans un ETF capitalisant, pour comparer avec ta performance TWR.

- Symbole sans cours en base, ou dernier cours vieux de plus de RECENT_DAYS jours : tout l'historique, demandé avec des dates (period1, period2) : avec
  range=max, Yahoo ne rend qu'un cours par mois malgré interval=1d, et il en manque.
- Sinon : les 3 derniers mois, seuls les jours manquants sont ajoutés (et le dernier jour, encore mouvant, remplacé).
Une vérification au plus par heure et par symbole (cache), sauf force=True. Une erreur (réseau, réponse illisible) ne
lève jamais : elle est renvoyée dans le résultat, et les cours déjà en base restent utilisables.
Le téléchargement peut être coupé par le réglage BENCHMARKS_FETCH (False dans les tests : core/test_runner.py).

Yahoo Finance n'est pas une API officielle : si l'adresse change, seule FETCH_URL et parse_chart sont à revoir.

Même source pour la variation du jour des placements de portfolio (fetch_quotes, parse_quote : wealth/day_changes.py),
lue par lots de SPARK_BATCH symboles (adresse « spark », même format de réponse que « chart » pour chaque symbole).

Pause : une réponse 429 (trop de requêtes) ou 403 arrête tous les appels à Yahoo du site pendant PAUSE_SECONDS (clé de
cache commune à tous les processus) : ETF de comparaison comme variations du jour gardent leurs derniers cours, plutôt
que d'insister et de faire bloquer l'adresse du serveur.
"""
import datetime
import logging
import time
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
SPARK_URL = "https://query1.finance.yahoo.com/v7/finance/spark"
SPARK_BATCH = 20  # symboles par requête « spark »
PAUSE_KEY = "yahoo-paused"
PAUSE_SECONDS = 3600
LIMITED = {403, 429}  # réponses qui veulent dire « trop de requêtes » : pause de tous les appels


def paused() -> bool:
    """Vrai pendant la pause qui suit un 429 ou un 403 de Yahoo."""
    return bool(cache.get(PAUSE_KEY))


def pause_if_limited(exc: Exception) -> bool:
    """Met tous les appels à Yahoo en pause si `exc` est une réponse 429 ou 403 ; vrai dans ce cas."""
    status = getattr(getattr(exc, "response", None), "status_code", None)
    if status in LIMITED:
        cache.set(PAUSE_KEY, 1, PAUSE_SECONDS)
        logger.warning("Yahoo Finance répond %s : appels en pause pour %s s", status, PAUSE_SECONDS)
        return True
    return False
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


# Cours donnés en centièmes : devise de Yahoo -> devise (pence de Londres, cents des céréales à Chicago)
HUNDREDTHS = {"GBp": "GBP", "USX": "USD", "USx": "USD"}


def _whole_unit(currency: str):
    """Devise de Yahoo -> (devise, facteur) : « USX » (cents) -> ("USD", 0.01) ; les autres telles quelles."""
    return (HUNDREDTHS[currency], 0.01) if currency in HUNDREDTHS else (currency, 1.0)


def parse_chart(payload: dict):
    """Réponse « chart » de Yahoo -> (devise, [(date, cours ajusté)]). Jours sans cours ignorés. Lève si inattendue."""
    result = payload["chart"]["result"][0]
    meta = result["meta"]
    currency, scale = _whole_unit(str(meta["currency"]))
    offset = int(meta.get("gmtoffset") or 0)  # date du jour de bourse sur place, pas à Greenwich
    stamps = result.get("timestamp") or []
    indicators = result["indicators"]
    adjusted = (indicators.get("adjclose") or [{}])[0].get("adjclose") or indicators["quote"][0]["close"]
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
    params = {"interval": "1d", "events": "div,split"}
    if full:
        params.update(period1=0, period2=int(time.time()) + 86400)
    else:
        params["range"] = "3mo"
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
        if not cache.add(f"benchmark-checked-daily-{symbol}", 1, CHECK_EVERY):
            return
    full = latest is None or (today - latest).days > RECENT_DAYS
    if paused():  # trop de requêtes il y a peu : les cours en base restent
        cache.delete(f"benchmark-checked-daily-{symbol}")
        update.errors[symbol] = "benchmarks_unreachable"
        return
    try:
        payload = _fetch(symbol, full)
    except Exception as exc:  # réseau, réponse HTTP en erreur, JSON illisible
        pause_if_limited(exc)
        logger.warning("Cours de %s injoignables : %s", symbol, exc.__class__.__name__)
        cache.delete(f"benchmark-checked-daily-{symbol}")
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


def enabled() -> bool:
    """Faux si le réglage BENCHMARKS_FETCH coupe tout téléchargement."""
    return getattr(settings, "BENCHMARKS_FETCH", True)


def update_benchmarks(ids=None, force: bool = False, today: datetime.date | None = None) -> Update:
    """Ajoute les cours manquants des ETF `ids` (tous par défaut). Ne lève jamais : voir Update.error."""
    update = Update()
    if not enabled():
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
    currency, scale = _whole_unit(str(meta["currency"]))
    offset = int(meta.get("gmtoffset") or 0)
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


def fetch_quotes(symbols) -> dict:
    """
    Variation du jour d'au plus SPARK_BATCH symboles en une requête « spark » (5 derniers jours) :
    {symbole: (devise, dernier cours, clôture d'avant, heure) ou None si Yahoo n'a rien de lisible pour lui}.
    Lève en cas d'erreur réseau ou de réponse HTTP en erreur (voir pause_if_limited).
    """
    params = {"symbols": ",".join(symbols), "range": "5d", "interval": "1d"}
    response = requests.get(SPARK_URL, params=params, headers=HEADERS, timeout=QUOTE_TIMEOUT)
    response.raise_for_status()
    results = (response.json().get("spark") or {}).get("result") or []
    found = {symbol: None for symbol in symbols}
    for item in results:
        symbol = str(item.get("symbol") or "").upper()
        if symbol not in found:
            continue
        try:
            found[symbol] = parse_quote({"chart": {"result": [item["response"][0]]}})
        except Exception:
            found[symbol] = None
    return found


def parse_closes(payload: dict):
    """Réponse « chart » -> (devise, [(jour, clôture)] triées), sans les dividendes. Jours sans cours ignorés."""
    result = payload["chart"]["result"][0]
    # parse_chart prend les cours ajustés quand il y en a : ici, seulement les clôtures
    return parse_chart({"chart": {"result": [{**result, "indicators": {"quote": result["indicators"]["quote"]}}]}})


def fetch_closes(symbol: str, days: int):
    """
    Clôtures quotidiennes d'un symbole sur les `days` derniers jours (tendance : wealth/trends.py), ou depuis sa cotation
    si elle est plus récente. Des dates plutôt que range : au-delà de quelques années, Yahoo ne rendrait qu'un cours par
    mois. Lève en cas d'erreur.
    """
    now = int(time.time())
    response = requests.get(
        FETCH_URL.format(symbol=symbol), params={"interval": "1d", "period1": now - days * 86400, "period2": now + 86400},
        headers=HEADERS, timeout=TIMEOUT,
    )
    response.raise_for_status()
    return parse_closes(response.json())


def parse_ranges(payload: dict):
    """
    Réponse « chart » -> (devise, [[jour ISO, plus bas, plus haut]] triés), cours bruts (sans les dividendes, corrigés
    des seules divisions de titres). Un jour sans plus bas ni plus haut prend sa clôture. Lève si inattendue.
    """
    result = payload["chart"]["result"][0]
    currency, scale = _whole_unit(str(result["meta"]["currency"]))
    if len(currency) != 3:
        raise ValueError("devise inattendue")
    offset = int(result["meta"].get("gmtoffset") or 0)
    quote = result["indicators"]["quote"][0]
    stamps = result.get("timestamp") or []
    empty = [None] * len(stamps)
    days = {}
    for stamp, low, high, close in zip(stamps, quote.get("low") or empty, quote.get("high") or empty, quote.get("close") or empty):
        known = [value for value in (low, high, close) if value is not None and value > 0]
        if not known:
            continue
        day = datetime.datetime.fromtimestamp(int(stamp) + offset, tz=datetime.timezone.utc).date().isoformat()
        before = days.get(day)
        values = [value * scale for value in known] + (before or [])
        days[day] = [min(values), max(values)]
    return currency.upper(), [[day, low, high] for day, (low, high) in sorted(days.items())]


def fetch_ranges(symbol: str, since: datetime.date):
    """Plus bas et plus haut de chaque jour d'un symbole depuis `since` (parse_ranges). Lève en cas d'erreur."""
    start = int(datetime.datetime.combine(since, datetime.time(), tzinfo=datetime.timezone.utc).timestamp())
    response = requests.get(
        FETCH_URL.format(symbol=symbol), params={"interval": "1d", "period1": start, "period2": int(time.time()) + 86400},
        headers=HEADERS, timeout=QUOTE_TIMEOUT,
    )
    response.raise_for_status()
    return parse_ranges(response.json())
