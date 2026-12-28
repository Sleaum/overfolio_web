"""
Tendance de chaque placement de portfolio : dernier cours comparé à son cours moyen des WINDOW_DAYS derniers jours
(page Volatility, graphique « Au-dessus ou en dessous de la tendance »), dans la devise de cotation.

- Même durée réelle pour tous, calée sur les actions : 200 séances de bourse font 290 jours de calendrier (environ
  252 séances par an). La moyenne d'une crypto, cotée tous les jours, porte donc sur 290 clôtures, celle d'une action
  sur 200 : les mêmes neuf mois et demi.
- Droite de régression : sur LINE_YEARS (20) ans, ou depuis la cotation si elle est plus récente (`years` : années
  utilisées ; le site prévient sous 20, 15 et 10 ans). Moindres carrés du logarithme des clôtures en fonction du jour :
  une croissance régulière de tant de % par an y est une droite, alors que les intérêts composés courberaient les cours
  eux-mêmes. L'écart au dernier jour est en écarts-types (σ) des clôtures autour de la droite.
- Cours : clôtures de Yahoo Finance sur 20 ans, en une requête par symbole, corrigées des divisions de titres mais pas des dividendes, comme sur les
  sites de bourse. Même symbole et même garde-fou sur la devise que la variation du jour (day_changes.py).
- Pas de moyenne pour un titre coté depuis moins de WINDOW_DAYS, ou dont le dernier cours est trop vieux.
- refresh_trends : après chaque synchronisation de portfolio (signals.py, en arrière-plan : start_trends). Un symbole
  est relu au plus une fois toutes les REFRESH_EVERY secondes, tous comptes confondus, et la pause d'une heure après un
  429 ou un 403 vaut aussi ici (benchmarks/yahoo.py). Ne lève jamais : une erreur laisse la moyenne précédente.
- price_trends : pour GET /api/data/history/?projection=1 (champ `price_trends`), {ligne: {symbol, pct, price, average,
  sigmas, line, sigma, years, currency, date}} (sigmas, line, sigma et years : null sans droite), ligne = line_key de daily.py.
Coupé par le réglage BENCHMARKS_FETCH (False dans les tests), comme les autres cours.
"""
import datetime
import logging
import math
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
LINE_YEARS = 20
LINE_DAYS = 7305  # 20 ans


def regression(closes):
    """[(jour, clôture)] -> (droite au dernier jour, écart-type des logarithmes autour d'elle), ou (None, None) si plat."""
    days = [day.toordinal() for day, _ in closes]
    values = [math.log(close) for _, close in closes]
    mean_day, mean = sum(days) / len(days), sum(values) / len(values)
    spread = sum((day - mean_day) ** 2 for day in days)
    slope = sum((day - mean_day) * (value - mean) for day, value in zip(days, values)) / spread
    gaps = [value - (mean + slope * (day - mean_day)) for day, value in zip(days, values)]
    sigma = (sum(gap * gap for gap in gaps) / len(gaps)) ** 0.5
    if sigma <= 1e-6:  # cours qui ne bouge pas : l'écart-type ne veut rien dire
        return None, None
    return math.exp(mean + slope * (days[-1] - mean_day)), sigma


def trend_of(closes, today: Optional[datetime.date] = None) -> Optional[dict]:
    """
    [(jour, clôture)] triées -> {price, average, line, sigma, years, last_date}, ou None (plus coté). Coté depuis trop peu
    de temps : average, line, sigma et years vides.
    """
    today = today or datetime.date.today()
    if not closes:
        return None
    last_date, price = closes[-1]
    start = last_date - datetime.timedelta(days=WINDOW_DAYS)
    if (today - last_date).days > MAX_AGE:
        return None
    period = [(day, close) for day, close in closes if day > start]
    if closes[0][0] > start + datetime.timedelta(days=START_MARGIN) or len(period) < MIN_CLOSES:
        return {"years": None, "price": price, "average": None, "line": None, "sigma": None, "last_date": last_date}
    average = sum(close for _, close in period) / len(period)
    # Droite : 20 ans, ou tous les cours d'un titre plus récent
    line_start = last_date - datetime.timedelta(days=LINE_DAYS)
    long_period = [(day, close) for day, close in closes if day > line_start]
    line, sigma = regression(long_period)
    whole = long_period[0][0] <= line_start + datetime.timedelta(days=START_MARGIN)
    years = LINE_YEARS if whole else (last_date - long_period[0][0]).days / 365.25
    return {"years": years if sigma else None, "price": price, "average": average, "line": line, "sigma": sigma, "last_date": last_date}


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
        key = f"price-trend-v2-{symbol}"
        if not cache.add(key, 1, REFRESH_EVERY):
            continue
        try:
            currency, closes = fetch_closes(symbol, LINE_DAYS + MAX_AGE)
        except Exception as exc:  # réseau, réponse HTTP en erreur, JSON illisible
            limited = pause_if_limited(exc)
            logger.warning("Cours sur 20 ans indisponibles (un symbole) : %s", exc.__class__.__name__)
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
            "pct": None if trend.gap_pct is None else round(trend.gap_pct, 4),  # vide : coté depuis trop peu de temps
            "price": trend.price,
            "average": trend.average,
            "sigmas": None if trend.gap_sigmas is None else round(trend.gap_sigmas, 4),
            "line": trend.line,
            "sigma": trend.sigma,
            "years": trend.years,
            "currency": trend.currency,
            "date": trend.last_date.isoformat(),
        }
    return found or None
