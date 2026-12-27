"""
Tendance de chaque placement de portfolio : dernier cours comparé à son cours moyen des WINDOW_DAYS derniers jours
(page Volatility, graphique « Au-dessus ou en dessous de la tendance »), dans la devise de cotation.

- Même durée réelle pour tous, calée sur les actions : 200 séances de bourse font 290 jours de calendrier (environ
  252 séances par an). La moyenne d'une crypto, cotée tous les jours, porte donc sur 290 clôtures, celle d'une action
  sur 200 : les mêmes neuf mois et demi.
- Cours : clôtures de Yahoo Finance sur un an, corrigées des divisions de titres mais pas des dividendes, comme sur les
  sites de bourse. Même symbole et même garde-fou sur la devise que la variation du jour (day_changes.py).
- Pas de moyenne pour un titre coté depuis moins de WINDOW_DAYS, ou dont le dernier cours est trop vieux.
- refresh_trends : après chaque synchronisation de portfolio (signals.py, en arrière-plan : start_trends). Un symbole
  est relu au plus une fois toutes les REFRESH_EVERY secondes, tous comptes confondus, et la pause d'une heure après un
  429 ou un 403 vaut aussi ici (benchmarks/yahoo.py). Ne lève jamais : une erreur laisse la moyenne précédente.
- price_trends : pour GET /api/data/history/?projection=1 (champ `price_trends`), {ligne: {symbol, pct, price, average,
  currency, date}}, ligne = line_key de daily.py.
Coupé par le réglage BENCHMARKS_FETCH (False dans les tests), comme les autres cours.
"""
import datetime
import logging
import threading
from typing import Optional

from django.conf import settings
from django.core.cache import cache
from django.db import connection
from requests import HTTPError

from benchmarks.models import PriceTrend
from benchmarks.yahoo import fetch_closes, pause_if_limited, paused
from fx.rates import ISO_CODES
from googlesheet.models import SheetTable

from .day_changes import HISTORY_TABLE, PORTFOLIO_TABLE, portfolio_symbols

logger = logging.getLogger(__name__)

WINDOW_DAYS = 290  # 200 séances de bourse
REFRESH_EVERY = 43200  # secondes : une demi-journée
START_MARGIN = 10  # jours : premier cours attendu au plus tard ce délai après le début (week-end, jours fériés)
MAX_AGE = 14  # jours : au-delà, le titre n'est plus coté
MIN_CLOSES = 30


def trend_of(closes, today: Optional[datetime.date] = None) -> Optional[dict]:
    """[(jour, clôture)] triées -> {price, average, last_date}, ou None (coté depuis trop peu de temps, ou plus coté)."""
    today = today or datetime.date.today()
    if not closes:
        return None
    last_date, price = closes[-1]
    start = last_date - datetime.timedelta(days=WINDOW_DAYS)
    if (today - last_date).days > MAX_AGE or closes[0][0] > start + datetime.timedelta(days=START_MARGIN):
        return None
    values = [close for day, close in closes if day > start]
    if len(values) < MIN_CLOSES:
        return None
    return {"price": price, "average": sum(values) / len(values), "last_date": last_date}


def refresh_trends(owner=None, today: Optional[datetime.date] = None) -> int:
    """Relit chez Yahoo la moyenne des symboles de portfolio de ce propriétaire ; nombre de moyennes enregistrées."""
    if not getattr(settings, "BENCHMARKS_FETCH", True):
        return 0
    table = SheetTable.objects.filter(user=owner, name=PORTFOLIO_TABLE).first()
    if table is None:
        return 0
    count = 0
    for symbol in sorted({symbol for symbol, _ in portfolio_symbols(table).values()}):
        # « EUR » ou « € » en Ticker : des liquidités, pas un titre
        if symbol in ISO_CODES or not symbol.isascii():
            continue
        if paused():
            break
        key = f"price-trend-{symbol}"
        if not cache.add(key, 1, REFRESH_EVERY):
            continue
        try:
            currency, closes = fetch_closes(symbol)
        except Exception as exc:  # réseau, réponse HTTP en erreur, JSON illisible
            limited = pause_if_limited(exc)
            logger.warning("Cours sur un an indisponibles (un symbole) : %s", exc.__class__.__name__)
            # Symbole refusé par Yahoo (404…) : inutile de le redemander à chaque synchronisation
            if limited or not isinstance(exc, (HTTPError, KeyError, ValueError, TypeError)):
                cache.delete(key)
            continue
        found = trend_of(closes, today)
        if found is None:
            PriceTrend.objects.filter(symbol=symbol).delete()
            continue
        PriceTrend.objects.update_or_create(symbol=symbol, defaults={"currency": currency, **found})
        count += 1
    return count


def start_trends(owner=None):
    """refresh_trends en arrière-plan (synchrone si DAY_QUOTES_IN_BACKGROUND est faux), comme la variation du jour."""
    if not getattr(settings, "BENCHMARKS_FETCH", True):
        return None
    if not getattr(settings, "DAY_QUOTES_IN_BACKGROUND", True):
        return refresh_trends(owner)

    def run():
        try:
            refresh_trends(owner)
        except Exception:
            logger.exception("Moyennes des cours non relues")
        finally:
            connection.close()  # connexion à la base ouverte par ce fil

    threading.Thread(target=run, name="price-trends", daemon=True).start()
    return None


def price_trends(history: SheetTable) -> Optional[dict]:
    """{ligne: {symbol, pct, price, average, currency, date}} des lignes de portfolio qui ont une moyenne, sinon None."""
    if history.name != HISTORY_TABLE:
        return None
    portfolio = SheetTable.objects.filter(user=history.user_id, name=PORTFOLIO_TABLE).first()
    if portfolio is None:
        return None
    symbols = portfolio_symbols(portfolio)
    trends = {trend.symbol: trend for trend in PriceTrend.objects.filter(symbol__in={symbol for symbol, _ in symbols.values()})}
    found = {}
    for key, (symbol, currency) in symbols.items():
        trend = trends.get(symbol)
        if trend is None or (currency and trend.currency != currency):
            continue  # pas de moyenne, ou un autre titre que celui de la feuille
        found[key] = {
            "symbol": symbol,
            "pct": round(trend.gap_pct, 4),
            "price": trend.price,
            "average": trend.average,
            "currency": trend.currency,
            "date": trend.last_date.isoformat(),
        }
    return found or None
