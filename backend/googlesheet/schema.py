"""
Colonnes connues de chaque onglet de la feuille : nom canonique, autres noms acceptés, type. Seule source de vérité
pour lire la feuille : le site reçoit les lignes déjà lues (GET /api/data/<onglet>/) et ne relit pas la feuille.

La base garde les cellules telles que la feuille les donne (SheetRow.data) : la normalisation se fait à la lecture
(normalize_rows), si bien qu'un nom accepté ajouté ici vaut tout de suite, sans resynchroniser.

Types :
- date : "AAAA-MM-JJ" ou None ;
- amount : nombre ou None, dans la devise de la feuille (converti dans la devise d'affichage par currencies.py) ;
- number : nombre ou None, jamais converti (quantité) ;
- text : texte sans espaces autour, "" si vide.
"""
import datetime
import math
import re
import unicodedata
from dataclasses import dataclass
from typing import Dict, Iterable, List, Optional, Tuple

from fx.rates import ISO_CODES

DATE, AMOUNT, NUMBER, TEXT = "date", "amount", "number", "text"


@dataclass(frozen=True)
class Column:
    name: str
    type: str
    aliases: Tuple[str, ...] = ()

    @property
    def names(self) -> Tuple[str, ...]:
        return (self.name, *self.aliases)


DATE_COLUMN = Column("Date", DATE, ("Mois", "Month"))
ASSETS = "Assets Master Currency"
LIABILITIES = "Liabilities Master Currency"
INVESTED = "Invested"

# portfolio, history et stock décrivent tous des positions.
POSITIONS = (
    DATE_COLUMN,
    Column("Asset", TEXT),
    Column("Sub Asset", TEXT, ("Sub-Asset", "SubAsset", "Sous-type", "Sous type")),
    Column("Instrument", TEXT, ("Instruments",)),
    Column("Ticker", TEXT, ("Symbol", "Symbole")),
    # Symbole Yahoo Finance, s'il n'est pas déduit du Ticker (wealth/day_changes.py) : variation du jour de Snapshot
    Column("Yahoo", TEXT, ("Yahoo Ticker", "Ticker Yahoo", "Symbole Yahoo", "Yahoo Symbol")),
    Column("Name", TEXT, ("Nom",)),
    Column("Envelope", TEXT, ("Enveloppe", "Account", "Compte", "Wrapper")),
    Column("Broker", TEXT, ("Courtier",)),
    Column("Area", TEXT, ("Zone", "Region", "Région", "Pays", "Country", "Localisation")),
    Column("Quantity", NUMBER, ("Quantité", "Quantite", "Qty")),
    Column(ASSETS, AMOUNT),
    Column(LIABILITIES, AMOUNT),
    # Montant investi dans la ligne (prix de revient, frais d'achat compris) : plus-values latentes de Snapshot et
    # Envelopes ; facultative
    Column(INVESTED, AMOUNT, ("Investi", "Montant investi", "Invested Master Currency", "Cost", "Cost basis", "Coût", "Prix de revient", "PRU total", "Book value")),
    # Prêt (sur la ligne de la dette) : taux annuel en % (1,5 pour 1,5 % ; une cellule au format pourcentage est
    # aussi comprise : PERCENT_COLUMNS), mensualité, date de fin. Facultatives : détail de « Tes crédits » (Flow)
    Column("Rate", NUMBER, ("Taux", "Taux d'intérêt", "Taux interet", "Interest rate", "Loan rate")),
    Column("Payment", AMOUNT, ("Mensualité", "Mensualite", "Monthly payment", "Échéance mensuelle")),
    Column("End Date", DATE, ("Date de fin", "Fin du prêt", "Fin du pret", "Maturity", "Loan end")),
    # Frais annuels de la ligne, en % par an (0,2 pour 0,2 % ; une cellule au format pourcentage est aussi
    # comprise : PERCENT_COLUMNS). Facultative, dans portfolio ou stock : frais de l'année d'Annual review
    Column("Fees", NUMBER, ("Frais", "Frais %", "Frais annuels", "Frais de gestion", "TER", "Expense ratio", "OCF", "Ongoing charges")),
    # Devise de cotation : un code, jamais un montant.
    Column("Currency Price", TEXT),
    Column("Sector", TEXT, ("Secteur",)),
    Column("Moat", TEXT, ("Avantage concurrentiel",)),
    Column("Rating", TEXT, ("Note SP Trié", "Note SP Trie", "Note SP", "S&P Rating", "SP Rating", "Notation", "Note")),
    Column("Business", TEXT, ("Business Model", "Modèle", "Modele")),
    Column("Exchange", TEXT, ("New Field", "Place", "Bourse", "Place de cotation")),
    # Indice suivi par un ETF (MSCI World, S&P 500…) : page Strategy, composition de l'indice (funds/catalog.py)
    Column("Index", TEXT, ("Indice", "Indice suivi", "Benchmark")),
)

SCHEMAS: Dict[str, Tuple[Column, ...]] = {
    "portfolio": POSITIONS,
    "history": POSITIONS,
    "stock": POSITIONS,
    "inout": (
        DATE_COLUMN,
        Column("In", AMOUNT, ("Entree", "Entrees")),
        Column("Out", AMOUNT, ("Sortie", "Sorties")),
        Column("Tax", AMOUNT, ("Taxe", "Taxes", "Impot", "Impots")),
        # Patrimoine où va la ligne : « financier » ou « usage » (prêt de la maison…). Facultative : Performance et Plan
        # (lib/flowWealth.js)
        Column("Wealth", TEXT, ("Patrimoine", "Type de patrimoine", "Wealth type")),
    ),
    # Facultatif : une ligne par enveloppe (PEA, assurance vie, livrets…), pour les plafonds et les dates clés
    # d'Envelopes (date d'ouverture, versements cumulés ; plafond et type si le nom ne les dit pas)
    "envelopes": (
        Column("Envelope", TEXT, ("Enveloppe", "Account", "Compte", "Wrapper")),
        Column("Opened", DATE, ("Date d'ouverture", "Ouverture", "Ouvert le", "Opening date", "Opened on", "Open date")),
        Column("Contributions", AMOUNT, ("Versements", "Versements cumulés", "Total versé", "Deposits")),
        Column("Ceiling", AMOUNT, ("Plafond", "Limit")),
        Column("Type", TEXT, ("Kind", "Catégorie")),
    ),
    # Facultatif : une ligne par revenu reçu (dividende, loyer, intérêts…), pour les revenus de l'année d'Annual review
    "income": (
        DATE_COLUMN,
        Column("Type", TEXT, ("Kind", "Nature", "Catégorie", "Categorie", "Category", "Revenu", "Income type")),
        Column("Instrument", TEXT, ("Source", "Placement", "Ligne")),
        Column("Envelope", TEXT, ("Enveloppe", "Account", "Compte", "Wrapper")),
        Column("Amount", AMOUNT, ("Montant", "Montant reçu", "Value", "Net")),
    ),
    "budget": (
        Column("Source", TEXT),
        Column("Destination", TEXT),
        Column("Value", AMOUNT, ("Valeur", "Montant")),
    ),
}

# Colonnes en % : une cellule au format pourcentage y est lue avec son signe (services._with_percents)
PERCENT_COLUMNS = tuple(column for column in POSITIONS if column.name in ("Rate", "Fees"))

# Onglet ajouté à la liste de synchronisation : seuls ses montants sont reconnus, pour rester convertis dans la
# devise d'affichage comme ceux des autres onglets.
OTHER_TABLE = (Column(ASSETS, AMOUNT), Column(LIABILITIES, AMOUNT))


def table_schema(table: str) -> Tuple[Column, ...]:
    return SCHEMAS.get(table, OTHER_TABLE)


# Onglets de positions, où les colonnes EUR, USD… sont des montants dans cette devise : relevés de « Patrimoine par
# devise » dans history, anciens relevés sans colonne d'actifs, total de la devise d'affichage pour la simulation.
CURRENCY_COLUMNS_TABLES = ("history", "portfolio", "stock")


# ---------- Noms de colonnes ----------

def normalize_name(name) -> str:
    """Sans casse, accents, espaces en trop, « _ » ni « - » : « Sous_type » et « sous-type » se valent."""
    text = unicodedata.normalize("NFD", str(name or ""))
    text = "".join(char for char in text if not unicodedata.combining(char))
    return re.sub(r"[\s_-]+", " ", text).strip().lower()


def find_column(columns: Iterable[str], names: Iterable[str]) -> Optional[str]:
    """Première colonne de la feuille (dans son ordre) qui porte l'un des noms."""
    wanted = {normalize_name(name) for name in names}
    return next((column for column in columns if normalize_name(column) in wanted), None)


def schema_column(table: str, name: str) -> Optional[Column]:
    return next((column for column in table_schema(table) if column.name == name), None)


def sheet_column(table: str, columns: Iterable[str], name: str) -> Optional[str]:
    """Colonne de la feuille pour le nom canonique `name` de l'onglet (ou ce nom seul s'il n'y est pas déclaré)."""
    known = schema_column(table, name)
    return find_column(columns, known.names if known else (name,))


def currency_token(column: str, code: str) -> bool:
    """Colonne de montants dans la devise `code` (« EUR », « Total USD »), pas un prix ni une dette."""
    name = str(column)
    if re.search(r"price|prix|quantit|unit|liabilit|dette|passif", name, re.I):
        return False
    return re.search(rf"(^|[^a-z]){code}([^a-z]|$)", name, re.I) is not None


def currency_columns(columns: Iterable[str]) -> Dict[str, str]:
    """{colonne de la feuille: code} des colonnes de montants par devise (EUR, USD…)."""
    return {column: code for column in columns for code in ISO_CODES if currency_token(column, code)}


def preferred_currency_columns(columns: Iterable[str]) -> Dict[str, str]:
    """
    {code: colonne de la feuille} : pour chaque devise, la colonne qui en porte le total. Une colonne d'actifs
    (« Assets USD ») passe avant une autre (« Total USD »), puis l'ordre de la feuille, comme le faisait le site.
    """
    found = currency_columns(columns)
    ordered = sorted(found, key=lambda column: re.search(r"asset|actif", str(column), re.I) is None)
    preferred: Dict[str, str] = {}
    for column in ordered:
        preferred.setdefault(found[column], column)
    return preferred


@dataclass(frozen=True)
class Resolved:
    """Correspondance entre les colonnes de la feuille et les noms canoniques d'un onglet."""
    columns: Tuple[str, ...]        # noms envoyés, dans l'ordre de la feuille
    sheet_names: Dict[str, str]     # {nom envoyé: nom dans la feuille}
    types: Dict[str, str]           # {nom envoyé: type}, colonnes connues seulement


def resolve_columns(table: str, columns: Iterable[str]) -> Resolved:
    """
    Nom canonique de chaque colonne de la feuille. Si deux colonnes portent des noms du même canonique, la première
    l'emporte et l'autre garde son nom. Une colonne inconnue passe telle quelle, sans type.
    """
    columns = list(columns)
    sheet_names, types = {}, {}
    for known in table_schema(table):
        found = find_column(columns, known.names)
        if found is not None and found not in sheet_names.values():
            sheet_names[known.name] = found
            types[known.name] = known.type
    canonical = {sheet: name for name, sheet in sheet_names.items()}
    currencies = (
        {column: code for code, column in preferred_currency_columns(columns).items()}
        if table in CURRENCY_COLUMNS_TABLES
        else {}
    )

    names = []
    for column in columns:
        name = canonical.get(column)
        if name is None and column in currencies and currencies[column] not in sheet_names:
            name = currencies[column]
            types[name] = AMOUNT
        if name is None:
            name = column if column not in sheet_names else f"{column} ({len(names) + 1})"
        sheet_names[name] = column
        names.append(name)
    return Resolved(tuple(names), {name: sheet_names[name] for name in names}, {name: types[name] for name in names if name in types})


# ---------- Cellules ----------

# Espaces (y compris insécables), symboles monétaires et signe % retirés (un taux « 1,5 % » se lit 1,5), virgule
# décimale acceptée.
_IGNORED = re.compile(r"[\s  €$£%]")
_DECIMAL = re.compile(r"^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$", re.I)


def to_number(value) -> Optional[float]:
    """Nombre de la cellule, ou None si elle est vide ou ne contient pas un nombre."""
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value) if math.isfinite(value) else None
    if not isinstance(value, str) or not value.strip():
        return None
    return _to_float(_IGNORED.sub("", value))


def _to_float(text: str) -> Optional[float]:
    """
    Séparateurs : avec une virgule et un point, le dernier des deux est la décimale
    (1.234,56 ou 1,234.56) ; un séparateur répété sépare les milliers (1.234.567, 1,234,567) ; seul, il est la
    décimale (12,5 ou 12.5 ; 1,234 se lit donc 1,234, à la française). Les milliers vont par groupes de 3 chiffres.
    """
    if "," in text and "." in text:
        decimal = "," if text.rfind(",") > text.rfind(".") else "."
        thousands = "." if decimal == "," else ","
        whole, _, fraction = text.rpartition(decimal)
        if not _grouped(whole, thousands):
            return None
        text = whole.replace(thousands, "") + "." + fraction
    elif text.count(",") > 1 or text.count(".") > 1:
        separator = "," if text.count(",") > 1 else "."
        if not _grouped(text, separator):
            return None
        text = text.replace(separator, "")
    else:
        text = text.replace(",", ".")
    return float(text) if _DECIMAL.match(text) else None


def _grouped(text: str, separator: str) -> bool:
    """1.234.567 : des groupes de 3 chiffres après le premier."""
    return re.fullmatch(rf"[+-]?\d{{1,3}}(\{separator}\d{{3}})*", text) is not None


_SERIAL_ORIGIN = datetime.date(1899, 12, 30)
_ISO = re.compile(r"^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)")
_DAY_FIRST = re.compile(r"^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?!\d)")


def to_date(value) -> Optional[datetime.date]:
    """2026-11-14, 2026/11/14, 14/11/2026, 14.11.2026, ou numéro de série Google Sheets (heure ignorée)."""
    if value is None or value == "" or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        if not math.isfinite(value) or not 20_000 <= value <= 80_000:
            return None
        return _SERIAL_ORIGIN + datetime.timedelta(days=int(value))
    text = str(value).strip()
    match = _ISO.match(text)
    if match:
        year, month, day = match.groups()
    else:
        match = _DAY_FIRST.match(text)
        if not match:
            return None
        day, month, year = match.groups()
    if not 1900 <= int(year) <= 2200:
        return None
    try:
        return datetime.date(int(year), int(month), int(day))
    except ValueError:
        return None


def to_text(value) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))  # 3.0 s'affiche « 3 », comme dans la feuille
    return str(value).strip()


def _empty(value) -> bool:
    return value is None or (isinstance(value, str) and not value.strip())


def parse_cell(kind: str, value):
    """(valeur normalisée, illisible) : une cellule remplie qu'on ne sait pas lire est vidée et signalée."""
    if kind == TEXT:
        return to_text(value), False
    if kind == DATE:
        day = to_date(value)
        return (day.isoformat() if day else None), day is None and not _empty(value)
    if kind in (AMOUNT, NUMBER):
        number = to_number(value)
        return number, number is None and not _empty(value)
    return value, False


@dataclass(frozen=True)
class Normalized:
    columns: Tuple[str, ...]
    rows: List[dict]
    types: Dict[str, str]
    sheet_names: Dict[str, str]
    invalid_cells: int


def normalize_rows(table: str, columns: Iterable[str], rows: Iterable[dict]) -> Normalized:
    """Lignes de la feuille avec les noms canoniques et les valeurs lues selon leur type."""
    resolved = resolve_columns(table, columns)
    pairs = list(zip(resolved.columns, (resolved.sheet_names[name] for name in resolved.columns)))
    invalid = 0
    out = []
    for data in rows:
        data = data or {}
        row = {}
        for name, sheet in pairs:
            kind = resolved.types.get(name)
            value, bad = parse_cell(kind, data.get(sheet)) if kind else (data.get(sheet, ""), False)
            row[name] = value
            invalid += bad
        out.append(row)
    return Normalized(resolved.columns, out, resolved.types, resolved.sheet_names, invalid)
