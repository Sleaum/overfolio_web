"""
Variation du jour de chaque placement de portfolio, lue chez Yahoo Finance, comme sur TradingView : dernier cours
comparé à la clôture de la séance d'avant, dans la devise de cotation (graphique « Variation des prix par sous-type »
de Snapshot, période « 1 jour »).

- Symbole d'une ligne : la colonne Yahoo si elle est remplie, sinon le Ticker traduit du format GOOGLEFINANCE
  (« EPA:CW8 » -> « CW8.PA », « NASDAQ:AAPL » -> « AAPL », « CURRENCY:BTCEUR » -> « BTC-EUR ») ; un Ticker sans préfixe
  est pris tel quel. Préfixe inconnu, ou ni Ticker ni Yahoo : pas de variation Yahoo pour cette ligne.
- Garde-fou : si la ligne a une devise de cotation (colonne Currency Price) et que Yahoo cote le symbole dans une autre
  devise, ce n'est pas le même titre (« MC » seul est Moelis & Co à New York, pas LVMH à Paris) : la ligne est écartée.
- refresh_day_quotes : après chaque synchronisation de portfolio (signals.py), relit les symboles de ce propriétaire
  (en parallèle, chacun au plus une fois toutes les REFRESH_EVERY secondes, tous comptes confondus) et garde le
  résultat dans DayQuote (benchmarks). Ne lève jamais : une erreur laisse le cours précédent.
- day_changes : pour GET /api/data/history/?projection=1 (champ `day_changes`), {ligne: {symbol, pct, currency, time}},
  ligne = « instrument|enveloppe|courtier » en minuscules, comme keyOf de lib/charts/volatility.js.
Coupé par le réglage BENCHMARKS_FETCH (False dans les tests), comme les ETF de comparaison.
"""
import logging
from concurrent.futures import ThreadPoolExecutor
from typing import Dict, Optional

from django.conf import settings
from django.core.cache import cache

from benchmarks.models import DayQuote
from benchmarks.yahoo import fetch_quote, parse_quote
from googlesheet.models import SheetTable
from googlesheet.schema import normalize_rows

logger = logging.getLogger(__name__)

PORTFOLIO_TABLE = "portfolio"
HISTORY_TABLE = "history"
KEY_COLUMNS = ("Instrument", "Envelope", "Broker")
REFRESH_EVERY = 300  # secondes
WORKERS = 8

# Préfixe de place GOOGLEFINANCE (ou TradingView) -> suffixe Yahoo Finance ; '' : cotation américaine, sans suffixe
EXCHANGE_SUFFIXES = {
    "NASDAQ": "", "NYSE": "", "NYSEARCA": "", "NYSEAMERICAN": "", "NYSEMKT": "", "BATS": "", "AMEX": "",
    "EPA": ".PA", "AMS": ".AS", "EBR": ".BR", "ELI": ".LS", "ETR": ".DE", "XETRA": ".DE", "FRA": ".F",
    "BIT": ".MI", "MIL": ".MI", "BME": ".MC", "SWX": ".SW", "VTX": ".SW", "LON": ".L", "LSE": ".L",
    "STO": ".ST", "CPH": ".CO", "HEL": ".HE", "OSL": ".OL", "VIE": ".VI", "TSE": ".TO", "TYO": ".T",
    "HKG": ".HK", "ASX": ".AX",
}
CRYPTO = ("BTC", "ETH", "SOL", "XRP", "ADA", "DOGE", "DOT", "LTC", "BNB")


def yahoo_symbol(ticker) -> Optional[str]:
    """Symbole Yahoo Finance d'un Ticker de la feuille, ou None s'il ne se traduit pas."""
    text = str(ticker or "").strip().upper().replace(" ", "")
    if not text:
        return None
    if ":" not in text:
        return text
    prefix, code = text.split(":", 1)
    if not code:
        return None
    if prefix == "CURRENCY":  # CURRENCY:BTCEUR -> BTC-EUR ; CURRENCY:EURUSD -> EURUSD=X
        base, quote = code[:-3], code[-3:]
        return f"{base}-{quote}" if base in CRYPTO else f"{code}=X"
    suffix = EXCHANGE_SUFFIXES.get(prefix)
    return None if suffix is None else f"{code.replace('.', '-') if suffix == '' else code}{suffix}"


def _line_key(row: dict) -> str:
    return "|".join(str(row.get(column) if row.get(column) is not None else "").strip().lower() for column in KEY_COLUMNS)


def portfolio_symbols(table: SheetTable) -> Dict[str, tuple]:
    """{ligne de portfolio: (symbole Yahoo, devise de cotation de la feuille ou '')} ; colonne Yahoo d'abord, sinon Ticker."""
    rows = normalize_rows(PORTFOLIO_TABLE, table.columns or [], table.rows.values_list("data", flat=True)).rows
    found = {}
    for row in rows:
        if not str(row.get("Instrument") or "").strip():
            continue
        symbol = str(row.get("Yahoo") or "").strip().upper() or yahoo_symbol(row.get("Ticker"))
        if symbol:
            currency = str(row.get("Currency Price") or "").strip().upper()
            found.setdefault(_line_key(row), (symbol, currency if len(currency) == 3 else ""))
    return found


def _read(symbol: str):
    try:
        return symbol, parse_quote(fetch_quote(symbol))
    except Exception as exc:  # réseau, symbole inconnu (404), réponse illisible
        logger.warning("Variation du jour de %s indisponible : %s", symbol, exc.__class__.__name__)
        return symbol, None


def refresh_day_quotes(owner=None) -> int:
    """Relit chez Yahoo la variation du jour des symboles de portfolio de ce propriétaire ; nombre de cours lus."""
    if not getattr(settings, "BENCHMARKS_FETCH", True):
        return 0
    table = SheetTable.objects.filter(user=owner, name=PORTFOLIO_TABLE).first()
    if table is None:
        return 0
    symbols = sorted({symbol for symbol, _ in portfolio_symbols(table).values() if cache.add(f"day-quote-{symbol}", 1, REFRESH_EVERY)})
    if not symbols:
        return 0
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        results = list(pool.map(_read, symbols))
    count = 0
    for symbol, quote in results:  # écriture en base ici, pas dans les fils
        if quote is None:
            cache.delete(f"day-quote-{symbol}")
            continue
        currency, price, previous, market_time = quote
        DayQuote.objects.update_or_create(
            symbol=symbol,
            defaults={"currency": currency, "price": price, "previous_close": previous, "market_time": market_time},
        )
        count += 1
    return count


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
