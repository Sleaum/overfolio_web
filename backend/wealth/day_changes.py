"""
Variation du jour de chaque placement de portfolio, lue chez Yahoo Finance, comme sur TradingView : dernier cours
comparé à la clôture de la séance d'avant, dans la devise de cotation (graphique « Variation par sous-type »
de Snapshot, période « 1 jour »).

- Symbole d'une ligne : la colonne Yahoo si elle est remplie, sinon le Ticker traduit du format GOOGLEFINANCE
  (« EPA:CW8 » -> « CW8.PA », « NASDAQ:AAPL » -> « AAPL », « CURRENCY:BTCEUR » -> « BTC-EUR ») ; un Ticker sans préfixe
  est pris tel quel. Préfixe inconnu, ou ni Ticker ni Yahoo : pas de variation Yahoo pour cette ligne.
- Garde-fou : si la ligne a une devise de cotation (colonne Currency Price) et que Yahoo cote le symbole dans une autre
  devise, ce n'est pas le même titre (« MC » seul est Moelis & Co à New York, pas LVMH à Paris) : la ligne est écartée.
- refresh_day_quotes : après chaque synchronisation de portfolio (signals.py, en arrière-plan : start_refresh), relit
  les symboles de ce propriétaire et garde le résultat dans DayQuote (benchmarks). Pour ménager Yahoo (adresse non
  officielle, une IP pour tout le site) :
  - un symbole est relu au plus une fois toutes les REFRESH_EVERY secondes, tous comptes confondus (cache en base,
    commun à tous les processus) : 1 000 comptes qui détiennent CW8.PA font un seul appel par quart d'heure ;
  - les symboles partent par lots de SPARK_BATCH en une requête (fetch_quotes), un lot après l'autre ;
  - un 429 ou un 403 met tous les appels à Yahoo en pause une heure (benchmarks/yahoo.py), lots restants compris.
  Ne lève jamais : une erreur laisse le cours précédent.
- day_changes : pour GET /api/data/history/?projection=1 (champ `day_changes`), {ligne: {symbol, pct, currency, time}},
  ligne = line_key de daily.py, comme lib/lineKeys.js.
Coupé par le réglage BENCHMARKS_FETCH (False dans les tests), comme les ETF de comparaison.
"""
import logging
import re
import threading
from typing import Dict, Optional, Tuple

from django.conf import settings
from django.core.cache import cache
from django.db import connection

from benchmarks.models import DayQuote
from benchmarks.yahoo import SPARK_BATCH, fetch_quotes, pause_if_limited, paused
from fx.rates import ISO_CODES
from googlesheet.models import SheetTable
from googlesheet.schema import normalize_rows

from .daily import line_key

logger = logging.getLogger(__name__)

PORTFOLIO_TABLE = "portfolio"
HISTORY_TABLE = "history"
REFRESH_EVERY = 900  # secondes : un quart d'heure

# Préfixe de place GOOGLEFINANCE (ou TradingView) -> suffixe Yahoo Finance ; '' : cotation américaine, sans suffixe
EXCHANGE_SUFFIXES = {
    "NASDAQ": "", "NYSE": "", "NYSEARCA": "", "NYSEAMERICAN": "", "NYSEMKT": "", "BATS": "", "AMEX": "",
    "EPA": ".PA", "AMS": ".AS", "EBR": ".BR", "ELI": ".LS", "ETR": ".DE", "XETRA": ".DE", "FRA": ".F",
    "BIT": ".MI", "MIL": ".MI", "BME": ".MC", "SWX": ".SW", "VTX": ".SW", "LON": ".L", "LSE": ".L",
    "STO": ".ST", "CPH": ".CO", "HEL": ".HE", "OSL": ".OL", "VIE": ".VI", "TSE": ".TO", "TYO": ".T",
    "HKG": ".HK", "ASX": ".AX", "KRX": ".KS", "KOSDAQ": ".KQ", "TSX": ".TO", "TSXV": ".V", "CVE": ".V", "NEO": ".NE",
    "TPE": ".TW", "SHA": ".SS", "SHE": ".SZ", "NSE": ".NS", "BOM": ".BO", "SGX": ".SI", "BKK": ".BK", "WSE": ".WA",
    "JSE": ".JO", "BVMF": ".SA", "TLV": ".TA",
    # Suffixe Yahoo écrit devant : « AS:WKL », « DE:UETW »
    "PA": ".PA", "AS": ".AS", "BR": ".BR", "LS": ".LS", "DE": ".DE", "MI": ".MI", "MC": ".MC", "SW": ".SW", "L": ".L",
    "ST": ".ST", "CO": ".CO", "HE": ".HE", "OL": ".OL", "VI": ".VI", "TO": ".TO", "KS": ".KS", "HK": ".HK", "AX": ".AX",
}
CRYPTO = ("BTC", "ETH", "SOL", "XRP", "ADA", "DOGE", "DOT", "LTC", "BNB")


def yahoo_symbol(ticker) -> Optional[str]:
    """Symbole Yahoo Finance d'un Ticker de la feuille, ou None s'il ne se traduit pas."""
    text = str(ticker or "").strip().upper()
    if ":" not in text:
        return text if text and " " not in text else None  # « 20 francs » : un nom, pas une cotation
    text = text.replace(" ", "")
    prefix, code = text.split(":", 1)
    if not code:
        return None
    if prefix == "CURRENCY":  # CURRENCY:BTCEUR -> BTC-EUR ; CURRENCY:EURUSD -> EURUSD=X
        base, quote = code[:-3], code[-3:]
        return f"{base}-{quote}" if base in CRYPTO else f"{code}=X"
    suffix = EXCHANGE_SUFFIXES.get(prefix)
    return None if suffix is None else f"{code.replace('.', '-') if suffix == '' else code}{suffix}"


# Métaux détenus en pièces ou en lingots, sans cotation : cours de l'once (contrat à terme, en dollars)
METALS = ((re.compile(r"\b(gold|or)\b"), "GC=F"), (re.compile(r"\b(silver|argent)\b"), "SI=F"))
METAL_TICKERS = {"", "XAU", "XAG", "GOLD", "SILVER", "OR", "ARGENT"}


def line_symbol(row) -> Optional[Tuple[str, str]]:
    """
    (symbole Yahoo, devise de cotation attendue ou '') d'une ligne, ou None. Dans l'ordre : la colonne Yahoo ; une crypto
    écrite par son code (« BTC » est aussi un ETF américain) : son cours en dollars, ou dans la devise de la ligne ; un
    métal précieux sans cotation : le cours de l'once ; sinon le Ticker traduit.
    """
    currency = str(row.get("Currency Price") or "").strip().upper()
    currency = currency if len(currency) == 3 and currency.isalpha() else ""  # « CA$ », « € » : pas un code
    written = str(row.get("Yahoo") or "").strip().upper()
    if written:
        return written, currency
    ticker = str(row.get("Ticker") or "").strip().upper()
    asset = str(row.get("Asset") or "").strip().lower()
    if asset.startswith("crypto") and ticker.isascii() and ticker.isalnum():
        quote = currency or "USD"
        return f"{ticker}-{quote}", quote
    unquoted = ticker in METAL_TICKERS or (":" not in ticker and (" " in ticker or ticker in ISO_CODES or not ticker.isascii() or ticker == "$"))
    if unquoted:
        kind = f"{asset} {str(row.get('Sub Asset') or '').strip().lower()}"
        for words, symbol in METALS:
            if words.search(kind):
                return symbol, ""
    symbol = yahoo_symbol(ticker)
    return (symbol, currency) if symbol else None


def portfolio_symbols(table: SheetTable) -> Dict[str, tuple]:
    """{ligne de portfolio: (symbole Yahoo, devise de cotation de la feuille ou '')} ; voir line_symbol."""
    rows = normalize_rows(PORTFOLIO_TABLE, table.columns or [], table.rows.values_list("data", flat=True)).rows
    found = {}
    for row in rows:
        if not str(row.get("Instrument") or "").strip():
            continue
        symbol = line_symbol(row)
        if symbol:
            found.setdefault(line_key(row), symbol)
    return found


def refresh_day_quotes(owner=None) -> int:
    """Relit chez Yahoo la variation du jour des symboles de portfolio de ce propriétaire ; nombre de cours lus."""
    if not getattr(settings, "BENCHMARKS_FETCH", True) or paused():
        return 0
    table = SheetTable.objects.filter(user=owner, name=PORTFOLIO_TABLE).first()
    if table is None:
        return 0
    wanted = sorted({symbol for symbol, _ in portfolio_symbols(table).values()})
    symbols = [symbol for symbol in wanted if cache.add(f"day-quote-{symbol}", 1, REFRESH_EVERY)]
    count = 0
    for start in range(0, len(symbols), SPARK_BATCH):
        batch = symbols[start:start + SPARK_BATCH]
        if paused():  # un lot précédent a reçu un 429 : on n'insiste pas
            results = dict.fromkeys(batch)
        else:
            try:
                results = fetch_quotes(batch)
            except Exception as exc:  # réseau, réponse HTTP en erreur, JSON illisible
                pause_if_limited(exc)
                logger.warning("Variations du jour indisponibles (%s symboles) : %s", len(batch), exc.__class__.__name__)
                results = dict.fromkeys(batch)
        for symbol, quote in results.items():
            if quote is None:
                cache.delete(f"day-quote-{symbol}")  # pas lu : on pourra réessayer avant le quart d'heure
                continue
            currency, price, previous, market_time = quote
            DayQuote.objects.update_or_create(
                symbol=symbol,
                defaults={"currency": currency, "price": price, "previous_close": previous, "market_time": market_time},
            )
            count += 1
    return count


def start_refresh(owner=None):
    """
    refresh_day_quotes en arrière-plan, pour que la synchronisation (« Actualiser ») n'attende pas Yahoo ; synchrone
    si le réglage DAY_QUOTES_IN_BACKGROUND est faux. Les graphiques reçoivent les nouveaux cours à leur prochain
    chargement.
    """
    if not getattr(settings, "BENCHMARKS_FETCH", True):
        return None
    if not getattr(settings, "DAY_QUOTES_IN_BACKGROUND", True):
        return refresh_day_quotes(owner)

    def run():
        try:
            refresh_day_quotes(owner)
        except Exception:
            logger.exception("Variation du jour non relue")
        finally:
            connection.close()  # connexion à la base ouverte par ce fil : fermée, pas laissée en suspens

    threading.Thread(target=run, name="day-quotes", daemon=True).start()
    return None


def day_changes(history: SheetTable) -> Optional[dict]:
    """{ligne: {symbol, pct, currency, time}} des lignes de portfolio dont Yahoo a une variation du jour, sinon None."""
    if history.name != HISTORY_TABLE:
        return None
    portfolio = SheetTable.objects.filter(user=history.user_id, name=PORTFOLIO_TABLE).first()
    if portfolio is None:
        return None
    symbols = portfolio_symbols(portfolio)
    quotes = {quote.symbol: quote for quote in DayQuote.objects.filter(symbol__in={symbol for symbol, _ in symbols.values()})}
    found = {}
    for key, (symbol, currency) in symbols.items():
        quote = quotes.get(symbol)
        if quote is None or (currency and quote.currency != currency):
            continue  # pas de cours, ou un autre titre que celui de la feuille
        found[key] = {
            "symbol": symbol,
            "pct": round(quote.change_pct, 4),
            "currency": quote.currency,
            "time": quote.market_time.isoformat(),
        }
    return found or None
