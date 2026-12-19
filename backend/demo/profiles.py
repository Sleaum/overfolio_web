"""
Feuilles de démo : six profils types, avec des données FICTIVES, au format d'une vraie feuille (mêmes onglets, mêmes
colonnes que le tutoriel). Rien ici ne vient d'une personne réelle.

Chaque profil décrit ses placements ligne par ligne (Line) : un prix qui évolue chaque mois (hausse moyenne `drift`,
à-coups d'ampleur `swing`), des parts achetées chaque mois (`buy`), ou une dette remboursée chaque mois (`repay`).
build_tables en tire les onglets, relevé par relevé, jusqu'au mois de `today` :

  history    un relevé par mois et par ligne, daté du 1er du mois ;
  portfolio  les positions du dernier relevé, datées de `today`, avec le montant investi (Invested : parts de départ
             et parts achetées, chacune au prix du jour de l'achat), les frais annuels des fonds (Fees : FEE_RATES) et,
             pour un prêt, son taux (Rate), sa mensualité (Payment : capital remboursé + intérêts du mois) et sa date de
             fin (End Date : quand le capital est remboursé) ;
  inout      versements du mois : parts achetées et capital remboursé (la page Performance les met à part) ;
  budget     d'où vient l'argent du mois et où il va (Source, Destination, Value) ;
  envelopes  une ligne par enveloppe (PEA, assurance vie, livrets…) : ouverte avant le premier relevé
             (OPENED_YEARS_BEFORE), versements cumulés (le montant investi de ses lignes), pour les plafonds et les dates
             clés d'Envelopes ;
  income     revenus reçus (Date, Type, Instrument, Envelope, Amount) : loyers, dividendes, intérêts (_income), pour les
             revenus de l'année d'Annual review.

Les noms de produits français restent en français (PEA, Livret A, Assurance vie…), le reste est en anglais, comme les
exemples du tutoriel : ce sont des données de feuille, que le site ne traduit pas.
Changer un profil : augmenter VERSION, pour que les feuilles déjà écrites en base soient refaites (services.py).
"""
import datetime
import math
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

from googlesheet.schema import ASSETS, INVESTED, LIABILITIES

VERSION = 7  # 2 : colonne Invested de portfolio ; 3 : Rate, Payment, End Date des prêts ; 4-5 : onglet envelopes ; 6 : onglet income ;
# 7 : colonne Fees de portfolio

# À-coups mois après mois (ceux des données d'exemple de la page de présentation, frontend/src/lib/sample.js), ramenés
# à une moyenne nulle : sur un an, seul `drift` fait monter ou baisser le prix.
_STEPS = (0, 1.2, -0.6, 1.9, 0.4, -1.4, 1.1, 0.8, -0.9, 1.6, 0.3, -0.5)
WOBBLE = tuple(step - sum(_STEPS) / len(_STEPS) for step in _STEPS)

POSITION_COLUMNS = ["Date", "Asset", "Sub Asset", "Instrument", "Envelope", "Area", "Quantity", ASSETS, LIABILITIES]
STOCK_COLUMNS = ["Ticker", "Sector", "Moat", "Rating", "Business", "Exchange"]
INOUT_COLUMNS = ["Date", "In", "Out", "Tax"]
LOAN_COLUMNS = ["Rate", "Payment", "End Date"]
FEES = "Fees"
# Frais annuels (en % par an) des fonds de portfolio, d'après leur nom : ETF, fonds, fonds euros (frais de gestion de
# l'assurance vie). Actions en direct, livrets, immobilier (SCPI : frais déjà retirés des loyers), or physique et crypto :
# pas de frais annuels.
FEE_RATES = {
    "ETF MSCI World": 0.2, "ETF Emerging Markets": 0.18, "ETF S&P 500": 0.07, "ETF Euro Government Bonds": 0.15,
    "Fonds euros": 0.6, "Company savings fund": 0.9, "Bond fund": 0.8, "Gold ETC": 0.12,
}
BUDGET_COLUMNS = ["Source", "Destination", "Value"]
ENVELOPE_COLUMNS = ["Envelope", "Opened", "Contributions"]
# Ancienneté de chaque enveloppe avant le premier relevé (en années), pour montrer des dates clés passées (assurance vie)
# et à venir (PEA) ; une enveloppe absente de la liste est ouverte au premier relevé
OPENED_YEARS_BEFORE = {"Assurance vie": 9, "Livret A": 12, "LEP": 4, "PEA": 1, "CTO": 6, "PEE": 2}
INCOME_COLUMNS = ["Date", "Type", "Instrument", "Envelope", "Amount"]
TABS = ("portfolio", "history", "inout", "budget", "envelopes", "income")


@dataclass(frozen=True)
class Line:
    """Une ligne de la feuille : un placement (quantité × prix) ou une dette (montant restant dû)."""

    asset: str
    sub: str
    instrument: str
    envelope: str = ""
    area: str = ""
    quantity: float = 1
    price: float = 1
    drift: float = 0.0  # hausse moyenne du prix par mois
    swing: float = 0.0  # ampleur des à-coups du prix
    buy: float = 0.0  # parts achetées chaque mois (versements)
    debt: float = 0.0  # dette : montant dû au premier relevé (la ligne n'a alors pas d'actif)
    repay: float = 0.0  # dette : capital remboursé chaque mois
    rate: float = 0.0  # dette : taux annuel en % (colonne Rate de portfolio ; mensualité et date de fin en découlent)
    stock: Tuple[str, ...] = ()  # action en direct : Ticker, Sector, Moat, Rating, Business, Exchange


@dataclass(frozen=True)
class Profile:
    id: str
    group: str  # filtre de la page Demo : start, family, stock, income
    highlight: str  # page de Charts à ouvrir en premier (son adresse : /charts/<highlight>)
    months: int  # nombre de relevés de history
    lines: Tuple[Line, ...]
    budget: Tuple[Tuple[str, str, float], ...]


def _stock(instrument, ticker, envelope, area, quantity, price, drift, swing, sector, moat, rating, business, exchange, buy=0.0):
    return Line(
        "public equity", "Stocks", instrument, envelope, area, quantity, price, drift, swing, buy,
        stock=(ticker, sector, moat, rating, business, exchange),
    )


def _cash(instrument, quantity, buy=0.0, envelope=None, drift=0.0025):
    return Line("fiat", "Cash", instrument, instrument if envelope is None else envelope, "France", quantity, 1, drift, 0, buy)


def _fonds_euros(quantity, buy=0.0, drift=0.0022):
    return Line("fiat", "Fonds euros", "Fonds euros", "Assurance vie", "France", quantity, 1, drift, 0, buy)


def _world_etf(envelope, quantity, price, buy=0.0):
    return Line("public equity", "ETF", "ETF MSCI World", envelope, "World", quantity, price, 0.008, 0.035, buy)


PROFILES: Tuple[Profile, ...] = (
    Profile(
        id="starter", group="start", highlight="flow", months=24,
        lines=(
            _cash("Livret A", 1200, buy=80),
            _cash("LEP", 800, buy=40, drift=0.0029),
            _world_etf("PEA", 4, 95, buy=1.5),
            Line("crypto", "Bitcoin", "Bitcoin", "", "", 0.004, 58000, 0.008, 0.15),
        ),
        budget=(
            ("Salary", "Budget", 1750),
            ("Budget", "Rent", 620), ("Budget", "Food", 320), ("Budget", "Transport", 75),
            ("Budget", "Leisure", 200), ("Budget", "Subscriptions", 45), ("Budget", "Savings", 490),
            ("Savings", "Livret A", 80), ("Savings", "LEP", 40), ("Savings", "PEA", 145), ("Savings", "Emergency fund", 225),
        ),
    ),
    Profile(
        id="young", group="start", highlight="performance", months=36,
        lines=(
            _world_etf("PEA", 120, 90, buy=3),
            Line("public equity", "ETF", "ETF Emerging Markets", "PEA", "Emerging markets", 100, 28, 0.004, 0.05, 4),
            _fonds_euros(6000, buy=120),
            _cash("Livret A", 9000, buy=30),
            Line("crypto", "Bitcoin", "Bitcoin", "", "", 0.03, 45000, 0.008, 0.15),
            Line("crypto", "Ethereum", "Ethereum", "", "", 0.8, 2400, 0.004, 0.2),
        ),
        budget=(
            ("Salary", "Budget", 3300),
            ("Budget", "Rent", 950), ("Budget", "Food", 420), ("Budget", "Transport", 120), ("Budget", "Leisure", 350),
            ("Budget", "Travel", 200), ("Budget", "Subscriptions", 60), ("Budget", "Savings", 1200),
            ("Savings", "PEA", 470), ("Savings", "Assurance vie", 280), ("Savings", "Livret A", 100),
            ("Savings", "Home deposit", 350),
        ),
    ),
    Profile(
        id="family", group="family", highlight="envelopes", months=48,
        lines=(
            Line("real estate", "Residence", "House", "", "France", 1, 300000, 0.0015),
            Line("real estate", "Residence", "Mortgage", "", "France", debt=215000, repay=850, rate=1.6),
            Line("public equity", "Funds", "Company savings fund", "PEE", "France", 900, 18, 0.005, 0.04, 6),
            _world_etf("PER", 60, 85, buy=1),
            _fonds_euros(15000, buy=150),
            _cash("Livret A", 12000),
            Line("depreciating", "Vehicle", "Car", "", "France", 1, 26000, -0.009),
            Line("depreciating", "Vehicle", "Car loan", "", "France", debt=18000, repay=350, rate=4.9),
        ),
        budget=(
            ("Salary 1", "Budget", 3500), ("Salary 2", "Budget", 2600), ("Family allowance", "Budget", 140),
            ("Budget", "Housing", 1250), ("Budget", "Food", 1100), ("Budget", "Children", 450), ("Budget", "Transport", 700),
            ("Budget", "Leisure", 400), ("Budget", "Taxes", 600), ("Budget", "Savings", 1740),
            ("Housing", "Mortgage", 1000), ("Housing", "Property tax", 120), ("Housing", "Energy", 130),
            ("Transport", "Car loan", 380), ("Transport", "Fuel", 220), ("Transport", "Car insurance", 100),
            ("Savings", "PEE", 110), ("Savings", "PER", 100), ("Savings", "Assurance vie", 330),
            ("Savings", "Holidays", 400), ("Savings", "Emergency fund", 800),
        ),
    ),
    Profile(
        id="picker", group="stock", highlight="strategy", months=36,
        lines=(
            _stock("ASML", "ASML", "PEA", "Netherlands", 10, 620, 0.006, 0.09, "Technology", "Wide", "A", "Semiconductor equipment", "Euronext"),
            _stock("LVMH", "MC", "PEA", "France", 9, 700, -0.004, 0.07, "Consumer", "Wide", "A+", "Luxury", "Euronext"),
            _stock("Air Liquide", "AI", "PEA", "France", 35, 160, 0.006, 0.04, "Materials", "Wide", "A", "Industrial gases", "Euronext", buy=0.5),
            _stock("TotalEnergies", "TTE", "PEA", "France", 90, 58, 0.002, 0.05, "Energy", "Narrow", "A+", "Oil & gas", "Euronext"),
            _stock("Schneider Electric", "SU", "PEA", "France", 25, 190, 0.01, 0.06, "Industrials", "Wide", "A-", "Electrical equipment", "Euronext"),
            _stock("Hermès", "RMS", "PEA", "France", 3, 2100, 0.007, 0.06, "Consumer", "Wide", "A", "Luxury", "Euronext"),
            _stock("Microsoft", "MSFT", "CTO", "USA", 22, 330, 0.011, 0.06, "Technology", "Wide", "AAA", "Software", "NASDAQ"),
            _stock("Apple", "AAPL", "CTO", "USA", 40, 170, 0.01, 0.07, "Technology", "Wide", "AA+", "Hardware", "NASDAQ"),
            _stock("Alphabet", "GOOGL", "CTO", "USA", 45, 130, 0.012, 0.08, "Communication", "Wide", "AA+", "Advertising", "NASDAQ"),
            _stock("Visa", "V", "CTO", "USA", 25, 240, 0.009, 0.05, "Financials", "Wide", "AA-", "Payments", "NYSE"),
            _stock("Johnson & Johnson", "JNJ", "CTO", "USA", 30, 160, 0.002, 0.04, "Health care", "Wide", "AAA", "Pharmaceuticals", "NYSE"),
            _stock("TSMC", "TSM", "CTO", "Taiwan", 40, 100, 0.018, 0.08, "Technology", "Wide", "AA-", "Semiconductors", "NYSE"),
            _stock("Toyota", "7203", "CTO", "Japan", 300, 16, 0.004, 0.05, "Consumer", "Narrow", "A+", "Automobiles", "Tokyo"),
            _stock("Nestlé", "NESN", "CTO", "Switzerland", 50, 100, -0.004, 0.03, "Consumer staples", "Wide", "AA-", "Food", "SIX"),
            _stock("Novo Nordisk", "NOVO B", "CTO", "Denmark", 40, 90, 0.006, 0.1, "Health care", "Wide", "AA-", "Pharmaceuticals", "Copenhagen"),
            _cash("PEA cash", 4000, buy=150, envelope="PEA", drift=0),
            _cash("Livret A", 8000),
        ),
        budget=(
            ("Salary", "Budget", 4200), ("Dividends", "Budget", 250),
            ("Budget", "Rent", 1200), ("Budget", "Food", 500), ("Budget", "Transport", 150), ("Budget", "Leisure", 400),
            ("Budget", "Subscriptions", 80), ("Budget", "Taxes", 520), ("Budget", "Savings", 1600),
            ("Savings", "PEA", 900), ("Savings", "CTO", 500), ("Savings", "Livret A", 200),
        ),
    ),
    Profile(
        id="fire", group="income", highlight="volatility", months=60,
        lines=(
            Line("public equity", "ETF", "ETF MSCI World", "CTO", "World", 1000, 85, 0.008, 0.035, 6),
            Line("public equity", "ETF", "ETF S&P 500", "CTO", "USA", 100, 420, 0.01, 0.04, 0.5),
            Line("bonds", "ETF", "ETF Euro Government Bonds", "Assurance vie", "Europe", 600, 110, 0.001, 0.01, 2),
            Line("real estate", "SCPI", "SCPI", "Assurance vie", "France", 350, 250, 0.001, 0.002),
            Line("real estate", "Rental", "Rental apartment", "", "France", 1, 190000, 0.0015),
            Line("real estate", "Rental", "Rental mortgage", "", "France", debt=140000, repay=700, rate=2.1),
            Line("commodity", "Gold", "Gold ETC", "CTO", "World", 120, 170, 0.007, 0.04),
            Line("crypto", "Bitcoin", "Bitcoin", "", "", 0.25, 38000, 0.008, 0.15),
            _cash("Livret A", 23000),
        ),
        budget=(
            ("Salary", "Budget", 5200), ("Rent received", "Budget", 850), ("Dividends", "Budget", 600),
            ("Budget", "Housing", 1100), ("Budget", "Food", 600), ("Budget", "Transport", 250), ("Budget", "Leisure", 450),
            ("Budget", "Taxes", 900), ("Budget", "Savings", 3350),
            ("Savings", "CTO", 1700), ("Savings", "Assurance vie", 450), ("Savings", "Rental mortgage", 700),
            ("Savings", "Livret A", 500),
        ),
    ),
    Profile(
        id="retire", group="income", highlight="snapshot", months=60,
        lines=(
            _fonds_euros(210000, drift=0.0018),
            Line("bonds", "Funds", "Bond fund", "PER", "Europe", 700, 105, 0.0015, 0.008, 1.5),
            Line("real estate", "Residence", "House", "", "France", 1, 185000, 0.0015),
            _world_etf("PEA", 450, 90),
            _cash("Livret A", 22950),
            Line("commodity", "Gold", "Gold coins", "", "France", 10, 1600, 0.008, 0.04),
        ),
        budget=(
            ("Salary", "Budget", 4100), ("Interest", "Budget", 300),
            ("Budget", "Housing", 450), ("Budget", "Food", 650), ("Budget", "Health", 180), ("Budget", "Leisure", 500),
            ("Budget", "Travel", 400), ("Budget", "Taxes", 720), ("Budget", "Gifts to children", 300),
            ("Budget", "Savings", 1200),
            ("Savings", "PER", 170), ("Savings", "Livret A", 330), ("Savings", "Assurance vie", 700),
        ),
    ),
)

PROFILE_BY_ID: Dict[str, Profile] = {profile.id: profile for profile in PROFILES}


def month_starts(today: datetime.date, months: int) -> List[datetime.date]:
    """Le 1er de chacun des `months` derniers mois, jusqu'au mois de `today` compris, du plus ancien au plus récent."""
    first = today.year * 12 + today.month - 1 - (months - 1)
    return [datetime.date((first + i) // 12, (first + i) % 12 + 1, 1) for i in range(months)]


def _money(value: float) -> float:
    return float(round(value))


def _loan(line: Line, date: datetime.date, debt: float) -> dict:
    """Taux, mensualité (capital du mois + intérêts du mois) et date de fin (capital remboursé) d'un prêt."""
    months = math.ceil(debt / line.repay) if line.repay else 0
    end = datetime.date(date.year + (date.month - 1 + months) // 12, (date.month - 1 + months) % 12 + 1, 1)
    return {
        "Rate": line.rate,
        "Payment": _money(line.repay + debt * line.rate / 100 / 12),
        "End Date": end.isoformat() if months else None,
    }


def _position(line: Line, date: datetime.date, quantity: float, price: float, debt: float, with_stock: bool, invested=None) -> dict:
    is_debt = bool(line.debt)
    row = {
        "Date": date.isoformat(),
        "Asset": line.asset,
        "Sub Asset": line.sub,
        "Instrument": line.instrument,
        "Envelope": line.envelope,
        "Area": line.area,
        "Quantity": "" if is_debt else round(quantity, 4),
        ASSETS: None if is_debt else _money(quantity * price),
        LIABILITIES: -_money(debt) if is_debt else None,
    }
    if invested is not None:
        row[INVESTED] = None if is_debt else _money(invested)
        row[FEES] = FEE_RATES.get(line.instrument)
        row.update(_loan(line, date, debt) if is_debt else {"Rate": None, "Payment": None, "End Date": None})
    if with_stock:
        row.update(dict(zip(STOCK_COLUMNS, line.stock or ("",) * len(STOCK_COLUMNS))))
    return row


def _income(line: Line, date: datetime.date, value: float) -> Optional[Tuple[str, float]]:
    """Revenu versé par la ligne le mois de `date` (valeur de la ligne ce mois-là) : (type, montant), ou None.

    Loyer chaque mois (5 % par an de la valeur du logement loué) ; SCPI chaque trimestre (4,5 % par an) ; actions du PEA
    en mai (2,5 %), celles du CTO chaque trimestre (1,6 % par an) ; intérêts des livrets et du fonds euros en décembre
    (la hausse de leur valeur sur l'année). Les ETF des démos sont capitalisants : pas de dividende."""
    month = date.month
    if line.debt or value <= 0:
        return None
    if line.sub == "Rental":
        return ("Rent", value * 0.05 / 12)
    if line.sub == "SCPI" and month in (1, 4, 7, 10):
        return ("Dividend", value * 0.045 / 4)
    if line.stock and line.envelope == "PEA" and month == 5:
        return ("Dividend", value * 0.025)
    if line.stock and line.envelope != "PEA" and month in (3, 6, 9, 12):
        return ("Dividend", value * 0.016 / 4)
    if line.asset == "fiat" and line.drift > 0 and month == 12:
        return ("Interest", value * line.drift * 12)
    return None


def build_tables(profile: Profile, today: datetime.date) -> Dict[str, Tuple[List[str], List[dict]]]:
    """{onglet: (colonnes, lignes)} : les onglets du profil, relevés jusqu'au mois de `today`, comme dans une feuille."""
    dates = month_starts(today, profile.months)
    with_stock = any(line.stock for line in profile.lines)
    history: List[dict] = []
    last: List[dict] = []
    flows = [0.0] * len(dates)
    income: List[dict] = []
    for n, line in enumerate(profile.lines):
        quantity, price, debt = line.quantity, line.price, line.debt
        invested = quantity * price  # prix de revient : parts de départ, puis chaque achat au prix du jour
        for i, date in enumerate(dates):
            if i > 0:
                price *= 1 + line.drift + WOBBLE[(i + n) % len(WOBBLE)] / 1.9 * line.swing
                if line.buy:
                    quantity += line.buy
                    flows[i] += line.buy * price
                    invested += line.buy * price
                if line.debt:
                    paid = min(line.repay, debt)
                    debt -= paid
                    flows[i] += paid
            history.append(_position(line, date, quantity, price, debt, False))
            paid = _income(line, date, quantity * price) if i > 0 else None
            if paid:
                kind, amount = paid
                income.append({"Date": date.isoformat(), "Type": kind, "Instrument": line.instrument, "Envelope": line.envelope, "Amount": _money(amount)})
        last.append(_position(line, today, quantity, price, debt, with_stock, invested))

    portfolio_columns = POSITION_COLUMNS + [INVESTED, *LOAN_COLUMNS, FEES] + (STOCK_COLUMNS if with_stock else [])
    inout = [
        {"Date": date.isoformat(), "In": _money(amount), "Out": 0.0, "Tax": 0.0}
        for date, amount in zip(dates[1:], flows[1:])
    ]
    budget = [{"Source": source, "Destination": target, "Value": float(value)} for source, target, value in profile.budget]
    # Enveloppes : ouvertes avant le premier relevé (OPENED_YEARS_BEFORE), versements cumulés = montant investi de leurs lignes
    deposits: Dict[str, float] = {}
    for row in last:
        if row["Envelope"] and row.get(INVESTED):
            deposits[row["Envelope"]] = deposits.get(row["Envelope"], 0.0) + row[INVESTED]
    envelopes = [
        {"Envelope": name, "Opened": dates[0].replace(year=dates[0].year - OPENED_YEARS_BEFORE.get(name, 0)).isoformat(), "Contributions": _money(amount)}
        for name, amount in deposits.items()
    ]
    return {
        "portfolio": (portfolio_columns, last),
        "history": (list(POSITION_COLUMNS), history),
        "inout": (list(INOUT_COLUMNS), inout),
        "budget": (list(BUDGET_COLUMNS), budget),
        "envelopes": (list(ENVELOPE_COLUMNS), envelopes),
        "income": (list(INCOME_COLUMNS), sorted(income, key=lambda row: row["Date"])),
    }


def summary(profile: Profile, today: datetime.date) -> dict:
    """Ce que la page Demo montre d'un profil : montants du dernier relevé (en euros), répartition, onglets."""
    _, rows = build_tables(profile, today)["portfolio"]
    by_asset: Dict[str, float] = {}
    for row in rows:
        if row[ASSETS]:
            by_asset[row["Asset"]] = by_asset.get(row["Asset"], 0.0) + row[ASSETS]
    assets = sum(by_asset.values())
    liabilities = sum(row[LIABILITIES] or 0.0 for row in rows)
    return {
        "id": profile.id,
        "group": profile.group,
        "highlight": profile.highlight,
        "months": profile.months,
        "tabs": list(TABS),
        "date": today.isoformat(),
        "assets": assets,
        "liabilities": liabilities,
        "net": assets + liabilities,
        "lines": len(rows),
        # Types d'actifs, du plus gros au plus petit : {asset, amount}
        "allocation": [
            {"asset": asset, "amount": amount}
            for asset, amount in sorted(by_asset.items(), key=lambda item: item[1], reverse=True)
        ],
    }


def find_profile(profile_id: str) -> Optional[Profile]:
    return PROFILE_BY_ID.get((profile_id or "").strip().lower())
