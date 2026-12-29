"""
Ce que la page Legends montre d'un investisseur : ses positions du dernier trimestre, une par société, et ce qui a
changé depuis le trimestre précédent. Fonctions pures.

- Plusieurs titres d'une même société (Alphabet A et C, Berkshire A et B) sont réunis ; les fonds cotés, non.
- Le mouvement compare les nombres d'actions, jamais les valeurs (un cours qui monte n'est pas un achat). Pour une
  société à plusieurs titres, chaque titre compte à son dernier cours connu.
- Une division d'action (nombre multiplié par 2, 3… et cours divisé d'autant) n'est pas un achat.
"""
from .sec import is_fund

SPLITS = (2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 30, 40, 50)
SAME = 0.001  # en dessous de 0,1 % d'actions en plus ou en moins : inchangé


def _company(line):
    """Identifiant de la société : les six premiers caractères du CUSIP désignent l'émetteur."""
    return line["cusip"] if is_fund({"issuer": line["issuer"], "title": line.get("title", "")}) else line["cusip"][:6]


def split_factor(before, after):
    """Facteur d'une division (ou d'un regroupement) d'actions entre deux trimestres ; 1 s'il n'y en a pas."""
    price_before, price_after = before["value"] / before["shares"], after["value"] / after["shares"]
    ratio = after["shares"] / before["shares"]
    factors = [factor for split in SPLITS for factor in (split, 1 / split)]
    likely = [factor for factor in factors if abs(price_before / price_after / factor - 1) < 0.2 and 0.7 < ratio / factor < 1.4]
    return min(likely, key=lambda factor: abs(ratio / factor - 1), default=1)


def _companies(lines):
    companies = {}
    for line in lines:
        companies.setdefault(_company(line), []).append(line)
    return companies


def _change(before, after):
    """Mouvement d'une société : ("new" | "add" | "cut" | "same", fraction d'actions en plus ou en moins)."""
    if not before:
        return "new", None
    old, new = {line["cusip"]: line for line in before}, {line["cusip"]: line for line in after}
    held = bought = 0
    for cusip in old.keys() | new.keys():
        was, now = old.get(cusip), new.get(cusip)
        price = (now or was)["value"] / (now or was)["shares"]
        held += (was["shares"] * (split_factor(was, now) if now else 1) if was else 0) * price
        bought += (now["shares"] if now else 0) * price
    change = bought / held - 1
    return ("same", 0) if abs(change) < SAME else ("add" if change > 0 else "cut", round(change, 4))


def portfolio(reports):
    """
    [dernier trimestre, trimestre d'avant] -> ce que montre la page :
    { period, filed, previous, total, positions: [{ id, name, tickers, value, share, move, change }], sold: [{ id, name, share }] }.
    `share` : part du portefeuille déclaré ; pour une position vendue, sa part au trimestre d'avant.
    Sans trimestre précédent, les mouvements sont inconnus (`move` vide).
    """
    last, before = reports[0], reports[1] if len(reports) > 1 else None
    now, was = _companies(last.lines), _companies(before.lines) if before else {}
    total = sum(line["value"] for line in last.lines)
    positions = []
    for key, lines in now.items():
        value = sum(line["value"] for line in lines)
        move, change = _change(was.get(key), lines) if before else ("", None)
        tickers = list(dict.fromkeys(ticker for line in lines for ticker in line["tickers"]))
        positions.append({"id": key, "name": lines[0]["name"], "tickers": tickers, "value": value, "share": round(value / total, 6), "move": move, "change": change})
    positions.sort(key=lambda position: -position["value"])
    before_total = sum(line["value"] for line in before.lines) if before else 0
    sold = [{"id": key, "name": lines[0]["name"], "share": round(sum(line["value"] for line in lines) / before_total, 6)} for key, lines in was.items() if key not in now]
    sold.sort(key=lambda item: -item["share"])
    return {
        "period": last.period.isoformat(),
        "filed": last.filed.isoformat(),
        "previous": before.period.isoformat() if before else None,
        "total": total,
        "positions": positions,
        "sold": sold,
    }
