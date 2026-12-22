"""
Total de portfolio gardé chaque jour (modèle PortfolioDay), pour la variation « 24h » de la page Snapshot.

- record_portfolio_day : après une synchronisation qui a enregistré portfolio (signals.py), garde son total du
  jour (le dernier de la journée remplace le précédent).
- previous_day : le relevé du jour le plus récent avant celui de la dernière synchronisation de portfolio (total et
  prix de chaque ligne), converti dans la devise d'affichage au taux de son jour ; envoyé avec GET /api/data/portfolio/ (champ `previous_day`).
- price_days : le prix de chaque ligne de portfolio, jour par jour, sur les PRICE_DAYS derniers jours, dans la devise
  d'affichage ; envoyé avec GET /api/data/history/?projection=1 (champ `price_days`). Les variations sur quelques jours
  (Snapshot « Variation par sous-type », Volatility : lib/charts/volatility.js) partent de ces prix gardés
  plutôt que d'une estimation entre deux relevés mensuels de history.
"""
import datetime
from typing import Optional

from django.utils import timezone

from fx.rates import RateBook
from googlesheet.models import SheetTable
from googlesheet.schema import ASSETS, LIABILITIES, normalize_rows, sheet_column, to_date

from .currencies import _round
from .models import PortfolioDay

PORTFOLIO_TABLE = "portfolio"
HISTORY_TABLE = "history"
PRICE_DAYS = 62  # jours de prix envoyés au site : assez pour les périodes courtes (au-delà, history suffit)
KEY_COLUMNS = ("Instrument", "Envelope", "Broker")


def line_key(row: dict) -> str:
    """
    Ligne d'un placement : « instrument|enveloppe|courtier », puis « |ticker » s'il y en a un (sans sa place de cotation :
    EPA:CW8 -> cw8), en minuscules ; comme lineKeyReader de frontend/src/lib/lineKeys.js. Le ticker sépare deux titres de
    même nom dans la même enveloppe. Les prix gardés avant qu'il ne compte ont la clé sans ticker : le site les relie.
    """
    parts = [str(row.get(column) if row.get(column) is not None else "").strip().lower() for column in KEY_COLUMNS]
    ticker = str(row.get("Ticker") or "").split(":")[-1].strip().lower()
    return "|".join([*parts, ticker] if ticker else parts)


def line_prices(table: SheetTable):
    """
    (date des positions ou None, {ligne: prix unitaire}) de portfolio, dans la devise de la feuille. Prix = Assets
    Master Currency / Quantity ; deux lignes identiques (achats successifs) sont additionnées ; une ligne sans montant ou
    sans quantité positifs n'a pas de prix.
    """
    rows = normalize_rows(PORTFOLIO_TABLE, table.columns or [], table.rows.values_list("data", flat=True)).rows
    sums, days = {}, []
    for row in rows:
        if not str(row.get("Instrument") or "").strip():
            continue
        amount, quantity = row.get(ASSETS), row.get("Quantity")
        if not (isinstance(amount, (int, float)) and isinstance(quantity, (int, float)) and amount > 0 and quantity > 0):
            continue
        day = to_date(row.get("Date"))
        if day:
            days.append(day)
        total = sums.setdefault(line_key(row), [0.0, 0.0])
        total[0] += amount
        total[1] += quantity
    prices = {key: round(amount / quantity, 6) for key, (amount, quantity) in sums.items()}
    return (max(days) if days else None), prices


def portfolio_totals(table: SheetTable):
    """
    (actifs ≥ 0, dettes ≤ 0) de portfolio, dans la devise de la feuille ; comme les repères du site (lib/amounts.js) :
    un montant négatif dans la colonne des actifs (découvert, marge) est une dette.
    """
    rows = normalize_rows(PORTFOLIO_TABLE, table.columns or [], table.rows.values_list("data", flat=True)).rows
    assets = sum(max(row.get(ASSETS) or 0, 0) for row in rows)
    debts = sum(min(row.get(LIABILITIES) or 0, 0) + min(row.get(ASSETS) or 0, 0) for row in rows)
    return float(assets), float(debts)


def record_portfolio_day(owner=None, day: Optional[datetime.date] = None) -> Optional[PortfolioDay]:
    """Garde le total de portfolio de ce propriétaire pour le jour `day` (aujourd'hui par défaut)."""
    table = SheetTable.objects.filter(user=owner, name=PORTFOLIO_TABLE).first()
    if table is None or sheet_column(PORTFOLIO_TABLE, table.columns or [], ASSETS) is None:
        return None
    assets, debts = portfolio_totals(table)
    positions_date, prices = line_prices(table)
    record, _ = PortfolioDay.objects.update_or_create(
        user=owner,
        day=day or timezone.localdate(),
        defaults={
            "assets": _round(assets),
            "liabilities": _round(debts),
            "currency": (table.currency or "EUR").upper(),
            "source": table.source,
            "positions_date": positions_date,
            "prices": prices,
        },
    )
    return record


def previous_day(table: SheetTable, display: str = "EUR") -> Optional[dict]:
    """
    {date, assets, liabilities, prices} du dernier jour gardé avant celui de la synchronisation de portfolio, dans la
    devise `display` (prices : {ligne: prix unitaire}, vide pour un relevé d'avant les prix gardés) ; None s'il n'y en a pas (le premier jour) ou s'il manque le taux de change de ce jour-là.
    """
    if table.name != PORTFOLIO_TABLE or table.synced_at is None:
        return None
    synced_day = timezone.localdate(table.synced_at)
    record = (
        PortfolioDay.objects.filter(user=table.user_id, source=table.source, day__lt=synced_day)
        .order_by("-day")
        .first()
    )
    if record is None:
        return None
    display = (display or "EUR").upper()
    factor = 1.0
    if record.currency != display:
        book = RateBook(since=record.day, codes={record.currency, display})
        source_rate, display_rate = book.rate(record.currency, record.day), book.rate(display, record.day)
        if not source_rate or not display_rate:
            return None  # pas de taux ce jour-là : pas de variation plutôt qu'une variation fausse
        factor = display_rate / source_rate
    return {
        "date": record.day.isoformat(),
        "assets": _round(record.assets * factor),
        "liabilities": _round(record.liabilities * factor),
        # Prix de chaque ligne ce jour-là (détail du 24 h de Snapshot : part due aux prix des placements cotés)
        "prices": {key: round(price * factor, 6) for key, price in (record.prices or {}).items()},
    }


def price_days(history: SheetTable, display: str = "EUR", today: Optional[datetime.date] = None) -> Optional[dict]:
    """
    Prix gardés de chaque ligne, jour par jour, sur les PRICE_DAYS derniers jours, dans la devise `display` :
    {keys: [ligne, ...], days: [{date, prices: [prix | null, ...]}]} (prix dans l'ordre de `keys`), ou None s'il n'y en a
    pas. Jour d'un relevé : la date de ses positions, sinon le jour de la synchronisation ; deux relevés du même jour :
    le plus récent. Seulement ceux du document d'où vient le portfolio actuel ; un jour sans taux de change est écarté.
    """
    if history.name != HISTORY_TABLE:
        return None
    portfolio = SheetTable.objects.filter(user=history.user_id, name=PORTFOLIO_TABLE).first()
    if portfolio is None:
        return None
    since = (today or timezone.localdate()) - datetime.timedelta(days=PRICE_DAYS)
    records = (
        PortfolioDay.objects.filter(user=history.user_id, source=portfolio.source, day__gte=since)
        .exclude(prices={})
        .order_by("day", "recorded_at")
    )
    by_date = {}
    for record in records:
        by_date[record.positions_date or record.day] = record  # le plus récent du jour remplace les autres
    if not by_date:
        return None
    display = (display or "EUR").upper()
    book = RateBook(since=min(by_date), codes={*(record.currency for record in by_date.values()), display})
    keys = sorted({key for record in by_date.values() for key in record.prices})
    days = []
    for day in sorted(by_date):
        record = by_date[day]
        factor = 1.0
        if record.currency != display:
            source_rate, display_rate = book.rate(record.currency, day), book.rate(display, day)
            if not source_rate or not display_rate:
                continue  # pas de taux ce jour-là : pas de prix plutôt qu'un prix faux
            factor = display_rate / source_rate
        prices = [round(record.prices[key] * factor, 6) if key in record.prices else None for key in keys]
        days.append({"date": day.isoformat(), "prices": prices})
    return {"keys": keys, "days": days} if days else None
