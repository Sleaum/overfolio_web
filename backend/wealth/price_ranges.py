"""
POST /api/price-ranges/ : le plus bas et le plus haut cours de lignes de la feuille sur des périodes, en euros, pour
encadrer le prix d'une vente ou d'un achat dont la feuille ne garde que le mois (page Taxes).

Reçoit {"lines": [{"key", "from", "to"}]} : `key` est la clé de ligne du site (line_key de daily.py, lib/lineKeys.js) ;
les deux jours sont compris. Répond {"ranges": [{"low", "high", "symbol"} ou null, …], "pending": bool}, dans l'ordre reçu.
En POST : les noms de tes placements ne vont ni dans une adresse, ni dans les journaux.

- Symbole : celui de la ligne (line_symbol de day_changes.py), lu dans history puis dans portfolio. Seuls les titres de
  la feuille du compte peuvent donc être demandés à Yahoo.
- Cours : plus bas et plus haut de chaque séance, gardés dans SymbolDays (benchmarks), communs à tous les comptes. Un
  symbole n'est relu que s'il manque des jours, au plus une fois par REFRESH_EVERY. Au plus MAX_FETCHES symboles et
  FETCH_SECONDS par appel ; le reste attend l'appel suivant (`pending`).
- Euros : chaque jour à son taux BCE, si bien que la fourchette tient aussi compte du change.
- null : pas de symbole, devise inattendue, titre inconnu de Yahoo ou pas de séance dans la période.
"""
import datetime
import logging
import time

from django.conf import settings
from django.core.cache import cache
from django.http import JsonResponse
from django.utils import timezone
from rest_framework.decorators import api_view

from benchmarks.models import SymbolDays
from benchmarks.yahoo import fetch_ranges, pause_if_limited, paused
from core.errors import error_response
from fx.rates import RateBook
from googlesheet.data_views import with_owner
from googlesheet.models import SheetTable
from googlesheet.schema import normalize_rows

from .daily import line_key
from .day_changes import line_symbol

logger = logging.getLogger(__name__)

MAX_LINES = 400
MAX_KEY_LENGTH = 400
MAX_FETCHES = 15
FETCH_SECONDS = 12
REFRESH_EVERY = 3600  # secondes : un symbole relu au plus une fois par heure
EARLIEST = datetime.date(1990, 1, 1)


def _clean_lines(body):
    """Lignes demandées -> [(clé, du, au)], ou None si elles ne sont pas valables."""
    lines = body.get("lines") if isinstance(body, dict) else None
    if not isinstance(lines, list) or len(lines) > MAX_LINES:
        return None
    cleaned = []
    for line in lines:
        if not isinstance(line, dict) or not isinstance(line.get("key"), str) or not 0 < len(line["key"]) <= MAX_KEY_LENGTH:
            return None
        try:
            start, end = datetime.date.fromisoformat(line["from"]), datetime.date.fromisoformat(line["to"])
        except (KeyError, TypeError, ValueError):
            return None
        if not EARLIEST <= start <= end:
            return None
        cleaned.append((line["key"].lower(), start, end))
    return cleaned


def owner_symbols(owner) -> dict:
    """{clé de ligne: (symbole Yahoo, devise attendue ou '')} des lignes de portfolio et de history de ce propriétaire."""
    found = {}
    for name in ("portfolio", "history"):
        table = SheetTable.objects.filter(user=owner, name=name).first()
        if table is None:
            continue
        for row in normalize_rows(name, table.columns or [], table.rows.values_list("data", flat=True)).rows:
            if not str(row.get("Instrument") or "").strip():
                continue
            symbol = line_symbol(row)
            if symbol and len(symbol[0]) > 30:  # SymbolDays.symbol
                symbol = None
            if symbol:
                key = line_key(row)
                found.setdefault(key, symbol)
                found.setdefault("|".join(key.split("|")[:3]), symbol)  # relevé d'avant la colonne Ticker
    return found


def _is_fresh(stored, since, until) -> bool:
    if stored is None or stored.since > since:
        return False
    # Une période finie avant la dernière lecture est complète ; sinon, au plus une lecture par heure
    return stored.fetched_at.date() > until or (timezone.now() - stored.fetched_at).total_seconds() < REFRESH_EVERY


def load_days(wanted) -> tuple:
    """{symbole: (du, au)} -> ({symbole: SymbolDays}, reste à lire). Ne lève jamais : une erreur garde les cours connus."""
    stored = {item.symbol: item for item in SymbolDays.objects.filter(symbol__in=wanted)}
    stale = [symbol for symbol, (since, until) in sorted(wanted.items()) if not _is_fresh(stored.get(symbol), since, until)]
    if not getattr(settings, "BENCHMARKS_FETCH", True):
        return stored, False
    started, fetched = time.monotonic(), 0
    for index, symbol in enumerate(stale):
        if paused():
            return stored, True
        if fetched >= MAX_FETCHES or time.monotonic() - started > FETCH_SECONDS:
            return stored, True
        since = min(wanted[symbol][0], stored[symbol].since) if symbol in stored else wanted[symbol][0]
        if not cache.add(f"symbol-days-{symbol}-{since.isoformat()}", 1, REFRESH_EVERY):
            continue  # lu il y a peu sans résultat, ou en train de l'être
        fetched += 1
        try:
            currency, days = fetch_ranges(symbol, since)
        except Exception as exc:  # réseau, réponse HTTP en erreur, réponse illisible
            pause_if_limited(exc)
            logger.warning("Cours extrêmes de %s illisibles : %s", symbol, exc.__class__.__name__)
            continue
        stored[symbol], _ = SymbolDays.objects.update_or_create(
            symbol=symbol, defaults={"currency": currency, "since": since, "days": days, "fetched_at": timezone.now()}
        )
    return stored, False


def euro_range(stored, start, end, book):
    """(plus bas, plus haut) en euros des séances de `start` à `end` compris, ou None."""
    lows, highs = [], []
    first, last = start.isoformat(), end.isoformat()
    for day, low, high in stored.days:
        if first <= day <= last:
            rate = book.rate(stored.currency, datetime.date.fromisoformat(day))
            if rate:
                lows.append(low / rate)
                highs.append(high / rate)
    return (min(lows), max(highs)) if lows else None


@api_view(["POST"])
@with_owner
def price_ranges(request, owner):
    lines = _clean_lines(request.data)
    if lines is None:
        return error_response("Périodes non valables.", "invalid_price_ranges", 400)
    symbols = owner_symbols(owner) if lines else {}
    found = [symbols.get(key) or symbols.get("|".join(key.split("|")[:3])) for key, _, _ in lines]
    wanted = {}
    for (_, start, end), symbol in zip(lines, found):
        if symbol:
            since, until = wanted.get(symbol[0], (start, end))
            wanted[symbol[0]] = (min(since, start), max(until, end))
    stored, pending = load_days(wanted)
    book = RateBook(since=min((start for _, start, _ in lines), default=None), codes={item.currency for item in stored.values()})
    ranges = []
    for (_, start, end), symbol in zip(lines, found):
        item = stored.get(symbol[0]) if symbol else None
        known = item and (not symbol[1] or symbol[1] == item.currency)  # autre devise : ce n'est pas le même titre
        bounds = euro_range(item, start, end, book) if known else None
        ranges.append({"low": bounds[0], "high": bounds[1], "symbol": symbol[0]} if bounds else None)
    return JsonResponse({"ranges": ranges, "pending": pending})
