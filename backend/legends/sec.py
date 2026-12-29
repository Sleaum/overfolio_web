"""
Lecture des déclarations 13F à la SEC (sec.gov, EDGAR) : données publiques, sans clé ni compte, réutilisables en citant
la SEC. Fonctions pures, sans réseau ni base (legends/update.py s'en charge).

- Liste des déclarations d'une société : data.sec.gov/submissions/CIK##########.json ;
- une déclaration : le fichier .txt de son dossier, qui réunit la page de garde et le tableau des positions (XML) ;
- symboles boursiers : sec.gov/files/company_tickers.json (la déclaration n'en donne pas), reliés par le nom.

Pièges connus :
- le tableau est écrit avec ou sans préfixe XML (<ns1:infoTable>) ;
- un même titre peut occuper plusieurs lignes (Berkshire, par filiale) : elles sont additionnées ;
- depuis 2023 les montants sont en dollars, mais certains déclarent encore en milliers (Baupost) : reconnu au cours
  qu'ils donnent (valeur / nombre d'actions), voir `_unit` ;
- options (putCall) et obligations (PRN) : ignorées, ce ne sont pas des actions détenues ;
- une déclaration rectificative (13F-HR/A) remplace la première (RESTATEMENT) ou y ajoute des lignes (NEW HOLDINGS).
"""
import datetime
import re
import statistics
import xml.etree.ElementTree as ElementTree

SUBMISSIONS = "https://data.sec.gov/submissions/CIK{cik:010d}.json"
FILING = "https://www.sec.gov/Archives/edgar/data/{cik}/{folder}/{accession}.txt"
TICKERS = "https://www.sec.gov/files/company_tickers.json"
FORMS = ("13F-HR", "13F-HR/A")

ACCESSION = re.compile(r"\d{10}-\d{2}-\d{6}")
TABLE = re.compile(r"<(?:\w+:)?informationTable\b.*?</(?:\w+:)?informationTable>", re.S)
AMENDMENT = re.compile(r"<(?:\w+:)?amendmentType>\s*([^<]+?)\s*<", re.S)


def filing_url(cik, accession):
    return FILING.format(cik=cik, folder=accession.replace("-", ""), accession=accession)


def list_reports(payload, count=2):
    """Les `count` derniers trimestres déclarés : [(fin du trimestre, [(date de dépôt, numéro), … dans l'ordre])]."""
    recent = payload["filings"]["recent"]
    periods = {}
    for form, accession, period, filed in zip(recent["form"], recent["accessionNumber"], recent["reportDate"], recent["filingDate"]):
        if form in FORMS and ACCESSION.fullmatch(accession):
            key = datetime.date.fromisoformat(period)
            # La déclaration d'origine d'abord, puis les rectificatives, dans l'ordre de leur dépôt
            periods.setdefault(key, []).append((form != "13F-HR", datetime.date.fromisoformat(filed), accession))
    return [(period, [(filed, accession) for _, filed, accession in sorted(periods[period])]) for period in sorted(periods, reverse=True)[:count]]


def _unit(lines):
    """1 si les valeurs sont en dollars, 1000 si elles sont en milliers : aucun portefeuille n'a un cours médian sous 1 $."""
    prices = [line["value"] / line["shares"] for line in lines if line["shares"]]
    return 1000 if prices and statistics.median(prices) < 1 else 1


def parse_filing(text):
    """Texte d'une déclaration -> (lignes, "RESTATEMENT" | "NEW HOLDINGS" | ""), une ligne par titre (CUSIP)."""
    table = TABLE.search(text)
    if not table:
        raise ValueError("tableau des positions absent")
    lines = {}
    for row in ElementTree.fromstring(table.group(0)):
        cells = {node.tag.rpartition("}")[2]: (node.text or "").strip() for node in row.iter()}
        if cells.get("putCall") or cells.get("sshPrnamtType") != "SH":
            continue
        cusip = cells["cusip"].upper()
        line = lines.setdefault(cusip, {"cusip": cusip, "issuer": cells["nameOfIssuer"], "title": cells.get("titleOfClass", ""), "value": 0, "shares": 0})
        line["value"] += float(cells["value"])
        line["shares"] += float(cells["sshPrnamt"])
    found = list(lines.values())
    unit = _unit(found)
    for line in found:
        line["value"] = round(line["value"] * unit)
        line["shares"] = round(line["shares"])
    amendment = AMENDMENT.search(text)
    return found, amendment.group(1).upper() if amendment else ""


def merge_filings(filings):
    """Déclarations d'un trimestre (résultats de parse_filing, dans l'ordre) -> une ligne par titre, de la plus grosse à la plus petite."""
    lines = {}
    for found, amendment in filings:
        if amendment != "NEW HOLDINGS":
            lines = {}
        for line in found:
            known = lines.get(line["cusip"])
            if known:
                known["value"] += line["value"]
                known["shares"] += line["shares"]
            else:
                lines[line["cusip"]] = dict(line)
    return sorted((line for line in lines.values() if line["value"] > 0), key=lambda line: -line["value"])


# ---- Noms et symboles boursiers

# Abréviations de la SEC dans les noms de sociétés
WORDS = {
    "AMER": "AMERICAN", "AMERICA": "AMERICAN", "BANCORPORATION": "BANCORP", "BRDS": "BRANDS", "ENTERPRISE": "ENTERPRISES", "ENTMT": "ENTERTAINMENT",
    "ENTERTAINM": "ENTERTAINMENT", "FINL": "FINANCIAL", "INSTRS": "INSTRUMENTS", "INTL": "INTERNATIONAL", "LABS": "LABORATORIES", "MANUFAC": "MANUFACTURING",
    "MATLS": "MATERIALS", "MFG": "MANUFACTURING", "MTR": "MOTOR", "NATL": "NATIONAL", "PAC": "PACIFIC", "PETE": "PETROLEUM",
    "PRODS": "PRODUCTS", "RES": "RESOURCES", "RESOUR": "RESOURCES", "RUBR": "RUBBER", "RY": "RAILWAY", "SEC": "SECURITY", "SEMICNDTR": "SEMICONDUCTOR", "SOLUTNS": "SOLUTIONS",
    "SVCS": "SERVICES", "SYS": "SYSTEMS", "TECHN": "TECHNOLOGIES", "TECHNOL": "TECHNOLOGIES", "TECHNOLOGY": "TECHNOLOGIES",
    "WTR": "WATER",
}
# Formes juridiques et mots sans valeur pour reconnaître une société
NOISE = {
    "THE", "INC", "INCORPORATED", "CORP", "CORPORATION", "CO", "COMPANY", "COS", "COMPANIES", "LTD", "LIMITED", "PLC", "LLC", "LP", "SA", "NV", "AG", "SE", "SPA",
    "JSC", "HLDG", "HLDGS", "HOLDING", "HOLDINGS", "GROUP", "GRP", "NEW", "DEL", "DE", "I", "L", "P", "N", "V", "S", "A", "ADR", "TRUST", "REIT", "OF", "AND", "COM", "MD", "NY", "IN", "HOLDI", "FORMERLY", "MTN", "BE", "SAB", "CV",
}
# Noms courts, plus parlants que ceux des déclarations ; clé : nom réduit par `name_key`
NAMES = {
    "ISHARES": "iShares", "AMAZON": "Amazon", "BANK AMERICAN": "Bank of America", "APPLOVIN": "AppLovin", "COCA COLA": "Coca-Cola", "DAVITA": "DaVita", "DNOW": "DNOW", "D R HORTON": "D.R. Horton",
    "IDEXX LABORATORIES": "IDEXX Laboratories", "INTERDIGITAL": "InterDigital", "KASPI KZ": "Kaspi.kz", "LOUISIANA PACIFIC": "Louisiana-Pacific",
    "MACYS": "Macy’s", "META PLATFORMS": "Meta", "MOODYS": "Moody’s", "MPLX": "MPLX", "MODINE MANUFACTURING": "Modine", "NVIDIA": "NVIDIA",
    "YORK TIMES": "New York Times", "OREILLY AUTOMOTIVE": "O’Reilly Automotive", "PDD": "PDD (Pinduoduo)", "SPACE EXPLORATION TECHNOLOGIES": "SpaceX",
    "SIRIUSXM": "SiriusXM", "TAIWAN SEMICONDUCTOR MANUFACTURING": "TSMC", "UBER TECHNOLOGIES": "Uber",
}
# Symboles des sociétés que le nom de la déclaration ne permet pas de retrouver dans la liste de la SEC
SYMBOLS = {
    "D R HORTON": ["DHI"], "GE AEROSPACE": ["GE"], "KASPI KZ": ["KSPI"], "MODINE MANUFACTURING": ["MOD"], "OREILLY AUTOMOTIVE": ["ORLY"],
    "SIRIUSXM": ["SIRI"], "YORK TIMES": ["NYT"], "MASTERCARD": ["MA"], "GOODYEAR TIRE RUBBER": ["GT"], "NAPCO SECURITY TECHNOLOGIES": ["NSSC"],
}
# Sigles à garder en capitales ; un mot court sans voyelle l'est toujours (NRG)
ACRONYMS = {"ADMA", "ADP", "AES", "AIG", "ASML", "CME", "CVS", "EOG", "EQT", "GE", "HP", "IBM", "KLA", "MSCI", "TJX", "UPS", "USA"}


def name_key(name):
    """Nom réduit à ce qui identifie la société : « CANADIAN NATL RY CO » et « Canadian National Railway Co » -> même clé."""
    text = re.sub(r"/.*$", "", name.upper().replace("&", " ").replace(".COM", " ").replace("'", "").replace("’", ""))
    words = [WORDS.get(word, word) for word in re.sub(r"[^A-Z0-9 ]", " ", text).split()]
    return " ".join(word for word in words if word not in NOISE) or " ".join(words)


def ticker_index(payload):
    """company_tickers.json -> {clé du nom: (nom, [symboles])} ; les actions de préférence (« BAC-PB ») sont écartées."""
    companies = {}
    for item in payload.values():
        if re.search(r"-P[A-Z]?$|-W[ST]?$", item["ticker"]):
            continue
        companies.setdefault(item["cik_str"], (item["title"], []))[1].append(item["ticker"].replace("-", "."))
    index = {}
    for title, tickers in companies.values():
        index.setdefault(name_key(title), (title, tickers))  # la plus grosse société d'abord, comme dans le fichier
    return index


def _word(word):
    """Un mot du nom : en minuscules avec une capitale, sauf un sigle ou un mot déjà écrit normalement."""
    if not word.isupper() or "&" in word or word in ACRONYMS or not re.search(r"[AEIOUY]", word):
        return word
    return word.lower() if word in {"OF", "AND", "DE"} else "-".join(part.capitalize() for part in word.split("-"))


def display_name(name):
    """Nom à afficher : sans forme juridique, abréviations de la SEC développées."""
    key = name_key(name)
    if key in NAMES:
        return NAMES[key]
    words = re.sub(r"/.*$", "", name).replace(",", " ").split()
    while len(words) > 1 and re.sub(r"[^A-Z]", "", words[-1].upper()) in NOISE | {""}:
        words.pop()
    return " ".join(_word(WORDS.get(word, word) if word not in {"TECHNOLOGY", "ENTERPRISE", "AMERICA"} else word) for word in words)


def name_lines(lines, index):
    """Ajoute à chaque ligne son nom à afficher et ses symboles. Un fonds coté garde aussi le nom de sa part."""
    for line in lines:
        key = name_key(line["issuer"])
        title, tickers = index.get(key, (line["issuer"], SYMBOLS.get(key, [])))
        if is_fund(line):
            line["name"], line["tickers"] = f"{display_name(line['issuer'])} {line['title']}".strip(), []
        else:
            line["name"], line["tickers"] = display_name(title), tickers
    return lines


def is_fund(line):
    """Fonds coté : plusieurs fonds ont le même émetteur (iShares), qui ne les réunit donc pas."""
    return bool(re.search(r"\bETF\b|\bISHARES\b|\bSPDR\b|\bVANGUARD\b|\bPROSHARES\b|\bINVESCO QQQ\b", f"{line['issuer']} {line['title']}".upper()))
