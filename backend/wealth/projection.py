"""
Mois prochain dans history, pour les graphiques de Flow et « Évolution de chaque enveloppe » (GET /api/data/history/?projection=1).

Les positions actuelles (table portfolio) deviennent le relevé du mois suivant : chaque ligne de portfolio est
recopiée dans les colonnes de history, datée du 1er du mois qui suit la date des positions. Rien n'est écrit en base :
les lignes sont ajoutées à la volée, après celles de history. Elles remplacent les lignes que la feuille recopiait
de portfolio avec une date écrite à la main.

- Montants : dans la devise de history (l'euro) ; un portfolio dans une autre devise (case M1) est converti au taux
  du jour des positions. Les devises de « Patrimoine par devise » et la devise d'affichage (`rate_day`, merged_rows)
  prennent le même taux, pas celui du mois prochain : Performance retrouve le patrimoine de Snapshot.
- Pas de doublon : si history a déjà un relevé ce mois-là (lignes pas encore effacées de la feuille, ou vrai relevé),
  rien n'est ajouté.
- Une ligne de portfolio sans Asset ni Instrument n'est pas recopiée (dans history, ce serait un objectif).
"""
import datetime
from typing import List, Optional, Tuple

from django.utils import timezone

from fx.rates import RateBook
from googlesheet.models import SheetTable
from googlesheet.schema import currency_columns, normalize_name, resolve_columns, schema_column, sheet_column, to_date, to_number

from .currencies import amount_columns, history_columns, row_fx, _round

PORTFOLIO_TABLE = "portfolio"
LABELS = ["Asset", "Instrument"]


def next_month(day: datetime.date) -> datetime.date:
    """1er du mois suivant : 23 novembre 2026 -> 1er décembre 2026."""
    return (day.replace(day=1) + datetime.timedelta(days=32)).replace(day=1)


def _labelled(data: dict, label_columns: List[str]) -> bool:
    return any(str(data.get(column) or "").strip() for column in label_columns)


def _column_mapping(table: str, columns: List[str], p_columns: List[str]) -> dict:
    """
    {colonne de history: colonne de portfolio qui la remplit, ou None}. Une colonne connue de schema.py se retrouve
    sous n'importe lequel de ses noms (« Enveloppe » dans history <- « Envelope » dans portfolio) ; une autre, sous le
    même nom écrit autrement (casse, accents).
    """
    history, portfolio = resolve_columns(table, columns), resolve_columns(PORTFOLIO_TABLE, p_columns)
    known = {name: portfolio.sheet_names[name] for name in portfolio.columns if schema_column(PORTFOLIO_TABLE, name)}
    by_name = {normalize_name(column): column for column in p_columns}
    mapping = {}
    for name in history.columns:
        column = history.sheet_names[name]
        found = known.get(name) if schema_column(table, name) else None
        mapping[column] = found or by_name.get(normalize_name(column))
    return mapping


def projected_rows(history: SheetTable, today: Optional[datetime.date] = None) -> Tuple[List[tuple], Optional[dict]]:
    """
    Lignes du mois prochain pour `history` (même propriétaire) : ([(data, computed)], infos), ou ([], None) s'il n'y a
    rien à ajouter. infos = {date, rows, unconverted, source_date}.
    """
    columns = list(history.columns or [])
    date_col = sheet_column(history.name, columns, "Date")
    if not date_col:
        return [], None
    portfolio = SheetTable.objects.filter(user_id=history.user_id, name=PORTFOLIO_TABLE).first()
    if portfolio is None:
        return [], None

    p_columns = list(portfolio.columns or [])
    p_rows = list(portfolio.rows.order_by("position").values_list("data", flat=True))
    p_labels = [column for column in (sheet_column(PORTFOLIO_TABLE, p_columns, name) for name in LABELS) if column]
    p_rows = [data or {} for data in p_rows if _labelled(data or {}, p_labels)]
    if not p_rows:
        return [], None

    # Date des positions : la plus récente de portfolio (selon la place de cotation, une photo porte plusieurs dates)
    p_date = sheet_column(PORTFOLIO_TABLE, p_columns, "Date")
    days = [day for day in (to_date(data.get(p_date)) for data in p_rows) if day] if p_date else []
    positions = max(days) if days else (today or timezone.localdate())
    target = next_month(positions)

    # Mois déjà relevé dans history : la feuille fait foi
    h_labels = [column for column in (sheet_column(history.name, columns, name) for name in LABELS) if column]
    for data in history.rows.values_list("data", flat=True):
        day = to_date((data or {}).get(date_col))
        if day and (day.year, day.month) == (target.year, target.month) and _labelled(data or {}, h_labels):
            return [], None

    mapping = _column_mapping(history.name, columns, p_columns)
    amounts = amount_columns(history.name, columns)
    sheet_currencies = currency_columns(columns)  # colonnes EUR, USD… de la feuille : remplies avec les montants calculés

    source = (portfolio.currency or "EUR").upper()
    target_currency = (history.currency or "EUR").upper()
    book = RateBook(since=min([*days, positions]))
    cols = history_columns(columns)

    extra, unconverted = [], 0
    for p_data in p_rows:
        data = {column: (p_data.get(mapping[column], "") if mapping[column] else "") for column in columns}
        data[date_col] = target.isoformat()
        day = (to_date(p_data.get(p_date)) if p_date else None) or positions
        if source != target_currency:
            source_rate, target_rate = book.rate(source, day), book.rate(target_currency, day)
            missing = False
            for column in amounts:
                value = to_number(data.get(column))
                if value is None:
                    continue
                if source_rate and target_rate:
                    data[column] = _round(value / source_rate * target_rate)
                else:
                    data[column] = ""  # pas de taux : montant écarté plutôt que faux
                    missing = True
            unconverted += missing
        fx, _ = row_fx(data, cols, book, target_currency, day)
        computed = {"rate_day": day.isoformat(), **({"fx": fx} if fx is not None else {})}
        for column, code in sheet_currencies.items():
            if mapping[column] is None:  # portfolio n'a pas cette colonne : valeur calculée
                data[column] = (fx or {}).get(code, "")
        extra.append((data, computed))

    return extra, {
        "date": target.isoformat(),
        "rows": len(extra),
        "unconverted": unconverted,
        "source_date": positions.isoformat(),
    }
