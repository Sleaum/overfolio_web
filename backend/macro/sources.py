"""
Indicateurs macroéconomiques de la rubrique Macro : où les lire et comment les lire.

Sources publiques, sans clé ni compte :
- OCDE (sdmx.oecd.org, SDMX-CSV) : taux de marché à 3 mois, à 10 ans et au jour le jour (DF_FINMARK) ;
- BRI, Banque des règlements internationaux (stats.bis.org, SDMX-CSV) : taux directeurs des banques centrales
  (WS_CBPOL), valeur du dernier jour ouvré du mois.

Un « job » est une requête : il donne une ou plusieurs séries, zone par zone. Zones du site : EA (zone euro), FR,
US, CN, TH. Une zone qu'une source ne couvre pas n'a pas de valeur (la page le dit). Les lignes sont lues par le
nom de leurs colonnes (en-tête SDMX-CSV), pas par leur place : une colonne ajoutée par la source ne gêne pas.
"""
import csv
import datetime
import io
import re

START = "2000-01"  # début de l'historique demandé

OECD = "https://sdmx.oecd.org/public/rest/data/"
OECD_QUERY = f"?startPeriod={START}&dimensionAtObservation=AllDimensions&format=csvfile"
BIS = "https://stats.bis.org/api/v2/data/dataflow/BIS/"

# Page de chaque source, pour la citer (son nom est traduit par le site : macroBoard.sourceNames)
SOURCES = {
    "oecd": {"url": "https://data-explorer.oecd.org/"},
    "bis": {"url": "https://data.bis.org/topics/CBPOL"},
}

# `series` : une clé fixe, ou (colonne, {code de la source: clé}) quand une requête donne plusieurs séries.
# `areas` : code de zone de la source -> zone du site ; les autres lignes sont ignorées.
JOBS = {
    "oecd_rates": {
        "source": "oecd",
        "url": OECD + "OECD.SDD.STES,DSD_STES@DF_FINMARK/USA+EA20+FRA+CHN.M.IR3TIB+IRLT+IRSTCI......" + OECD_QUERY,
        "format": "sdmx",
        "freq": "M",
        "series": ("MEASURE", {"IR3TIB": "rate_3m", "IRLT": "rate_10y", "IRSTCI": "rate_overnight"}),
        "areas": {"USA": "US", "EA20": "EA", "FRA": "FR", "CHN": "CN"},
    },
    "bis_policy": {
        "source": "bis",
        "url": BIS + f"WS_CBPOL/1.0/M.US+XM+CN+TH?startPeriod={START}&format=sdmx-csv",
        "format": "sdmx",
        "freq": "M",
        "series": "policy_rate",
        "areas": {"US": "US", "XM": "EA", "CN": "CN", "TH": "TH"},
    },
}


def _series_of(job):
    spec = job["series"]
    return [spec] if isinstance(spec, str) else list(spec[1].values())


# Série -> {job, freq, source}
SERIES = {key: {"job": name, "freq": job["freq"], "source": job["source"]} for name, job in JOBS.items() for key in _series_of(job)}

_YEAR = re.compile(r"^(\d{4})$")
_QUARTER = re.compile(r"^(\d{4})-?Q([1-4])$")
_MONTH = re.compile(r"^(\d{4})-?M?(\d{2})(?:-(\d{2}))?$")


def parse_period(text):
    """'2026' -> 1er janvier ; '2026-Q3' -> 1er juillet ; '2026-10' ou '2026-M10' -> 1er octobre ; '2026-10-15' -> 15 oct."""
    text = (text or "").strip()
    if match := _YEAR.match(text):
        return datetime.date(int(match[1]), 1, 1)
    if match := _QUARTER.match(text):
        return datetime.date(int(match[1]), 3 * (int(match[2]) - 1) + 1, 1)
    if match := _MONTH.match(text):
        return datetime.date(int(match[1]), int(match[2]), int(match[3] or 1))
    raise ValueError("période illisible")


def _number(text):
    try:
        value = float(str(text).strip())
    except (TypeError, ValueError):
        return None
    return value if value == value and abs(value) != float("inf") else None  # NaN, infini : écartés


def parse_sdmx_csv(text, job):
    """
    SDMX-CSV (OCDE, BRI) -> {(série, zone): {début de période: valeur}}. Une colonne peut porter son libellé
    (« TIME_PERIOD:Time period ») : seul l'identifiant avant « : » compte. Une période quotidienne compte pour son
    mois, avec la valeur du dernier jour. Lève ValueError si l'en-tête n'a pas les colonnes attendues.
    """
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    columns = {name.split(":")[0].strip().upper(): name for name in reader.fieldnames or []}
    spec = job["series"]
    wanted = ["REF_AREA", "TIME_PERIOD", "OBS_VALUE"] + ([] if isinstance(spec, str) else [spec[0]])
    if any(name not in columns for name in wanted):
        raise ValueError("colonnes SDMX absentes")
    days = {}
    for row in reader:
        area = job["areas"].get((row[columns["REF_AREA"]] or "").strip())
        series = spec if isinstance(spec, str) else spec[1].get((row[columns[spec[0]]] or "").strip())
        value = _number(row[columns["OBS_VALUE"]])
        if not area or not series or value is None:
            continue
        try:
            day = parse_period(row[columns["TIME_PERIOD"]])
        except ValueError:
            continue
        period = day.replace(day=1)
        points = days.setdefault((series, area), {})
        if period not in points or points[period][0] <= day:
            points[period] = (day, value)
    return {key: {period: value for period, (_, value) in points.items()} for key, points in days.items()}


PARSERS = {"sdmx": parse_sdmx_csv}
