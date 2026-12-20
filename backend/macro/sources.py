"""
Indicateurs macroéconomiques de la rubrique Macro : où les lire et comment les lire.

Sources publiques, sans clé ni compte :
- OCDE (sdmx.oecd.org, SDMX-CSV) : taux de marché à 3 mois, à 10 ans et au jour le jour (DF_FINMARK), inflation
  des États-Unis et de la Chine (DF_PRICES_ALL), taux de chômage mensuel (DF_IALFS_UNE_M), croissance du PIB sur un
  an, trimestre par trimestre (DF_QNA_EXPENDITURE_GROWTH_OECD), indicateur avancé et confiance des entreprises et des
  ménages (DF_CLI) ;
- BRI, Banque des règlements internationaux (stats.bis.org, SDMX-CSV) : taux directeurs des banques centrales
  (WS_CBPOL), valeur du dernier jour ouvré du mois ;
- Eurostat (ec.europa.eu, SDMX-CSV) : inflation harmonisée (IPCH) de la zone euro et de la France, sur un an ;
- Banque mondiale (api.worldbank.org, JSON) : séries annuelles, pour les zones que les autres ne couvrent pas
  (Thaïlande) et le monde.

Un « job » est une requête : il donne une ou plusieurs séries, zone par zone. Zones du site : EA (zone euro), FR,
US, CN, TH, et WLD (le monde) pour les séries annuelles. Une zone qu'une source ne couvre pas n'a pas de valeur (la
page le dit). Les lignes sont lues par le nom de leurs colonnes (en-tête SDMX-CSV), pas par leur place : une colonne
ajoutée par la source ne gêne pas.
"""
import csv
import datetime
import io
import re

START = "2000-01"  # début de l'historique demandé

OECD = "https://sdmx.oecd.org/public/rest/data/"
OECD_QUERY = f"?startPeriod={START}&dimensionAtObservation=AllDimensions&format=csvfile"
BIS = "https://stats.bis.org/api/v2/data/dataflow/BIS/"
EUROSTAT = "https://ec.europa.eu/eurostat/api/dissemination/sdmx/2.1/data/"
WORLD_BANK = "https://api.worldbank.org/v2/country/"
# Banque mondiale : zones du site (EMU : zone euro, WLD : le monde)
WB_AREAS = {"EMU": "EA", "FRA": "FR", "USA": "US", "CHN": "CN", "THA": "TH", "WLD": "WLD"}


def world_bank(indicator, series):
    """Requête d'un indicateur annuel de la Banque mondiale, pour toutes les zones du site et le monde."""
    return {
        "source": "worldbank",
        "url": f"{WORLD_BANK}{';'.join(WB_AREAS)}/indicator/{indicator}?format=json&date={START[:4]}:2100&per_page=2000",
        "format": "json",
        "freq": "A",
        "series": series,
        "areas": WB_AREAS,
    }


# Page de chaque source, pour la citer (son nom est traduit par le site : macroBoard.sourceNames)
SOURCES = {
    "oecd": {"url": "https://data-explorer.oecd.org/"},
    "bis": {"url": "https://data.bis.org/topics/CBPOL"},
    "eurostat": {"url": "https://ec.europa.eu/eurostat/web/hicp/database"},
    "worldbank": {"url": "https://data.worldbank.org/"},
}

# `series` : une clé fixe, ou (colonne, {code de la source: clé}) quand une requête donne plusieurs séries.
# `areas` : code de zone de la source -> zone du site ; les autres lignes sont ignorées. `area_column` : colonne de la
# zone quand ce n'est pas REF_AREA (Eurostat : geo).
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
    # Inflation sur un an, d'ensemble et sous-jacente (hors énergie et alimentation) : États-Unis et Chine à l'OCDE
    # (indice national), zone euro et France chez Eurostat (indice harmonisé)
    "oecd_prices": {
        "source": "oecd",
        "url": OECD + "OECD.SDD.TPS,DSD_PRICES@DF_PRICES_ALL,1.0/USA+CHN.M.N.CPI.PA._T+_TXCP01_NRG.N.GY" + OECD_QUERY,
        "format": "sdmx",
        "freq": "M",
        "series": ("EXPENDITURE", {"_T": "inflation", "_TXCP01_NRG": "inflation_core"}),
        "areas": {"USA": "US", "CHN": "CN"},
    },
    "eurostat_hicp": {
        "source": "eurostat",
        "url": EUROSTAT + f"prc_hicp_manr/M.RCH_A.CP00+TOT_X_NRG_FOOD.EA+FR?startPeriod={START}&format=SDMX-CSV",
        "format": "sdmx",
        "freq": "M",
        "series": ("COICOP", {"CP00": "inflation", "TOT_X_NRG_FOOD": "inflation_core"}),
        "areas": {"EA": "EA", "FR": "FR"},
        "area_column": "GEO",
    },
    # Inflation annuelle (moyenne de l'année) : la Thaïlande, que les sources mensuelles ne couvrent pas, et le monde
    "wb_inflation": world_bank("FP.CPI.TOTL.ZG", "inflation_annual"),
    # Taux de chômage (% de la population active, données corrigées des variations saisonnières) : pas la Chine
    "oecd_unemployment": {
        "source": "oecd",
        "url": OECD + "OECD.SDD.TPS,DSD_LFS@DF_IALFS_UNE_M,1.0/USA+FRA+EA.UNE_LF_M.PT_LF_SUB._Z.Y._T.Y_GE15._Z.M" + OECD_QUERY,
        "format": "sdmx",
        "freq": "M",
        "series": "unemployment",
        "areas": {"USA": "US", "FRA": "FR", "EA": "EA"},
    },
    # Croissance du PIB en volume, trimestre comparé au même trimestre de l'année d'avant
    "oecd_growth": {
        "source": "oecd",
        "url": OECD
        + "OECD.SDD.NAD,DSD_NAMAIN1@DF_QNA_EXPENDITURE_GROWTH_OECD,1.1/Q.Y.USA+FRA+EA+CHN.S1.S1.B1GQ._Z._Z._Z.PC.L.GY.T0102"
        + OECD_QUERY.replace(START, START[:4] + "-Q1"),
        "format": "sdmx",
        "freq": "Q",
        "series": "growth",
        "areas": {"USA": "US", "FRA": "FR", "EA": "EA", "CHN": "CN"},
    },
    # Chômage (estimation de l'OIT) et croissance du PIB, annuels : la Chine et la Thaïlande, et le monde
    "wb_unemployment": world_bank("SL.UEM.TOTL.ZS", "unemployment_annual"),
    "wb_growth": world_bank("NY.GDP.MKTP.KD.ZG", "growth_annual"),
    # Indicateur avancé composite (CLI) et confiance des entreprises et des ménages, indices centrés sur 100 (moyenne
    # de long terme). Zone euro : son indice de confiance (EA20) ; l'OCDE ne calcule pas son indicateur avancé, celui
    # des quatre grands pays européens (G4E : Allemagne, France, Italie, Royaume-Uni) en tient lieu.
    "oecd_cli": {
        "source": "oecd",
        "url": OECD + "OECD.SDD.STES,DSD_STES@DF_CLI/USA+FRA+EA20+G4E+CHN.M.LI+BCICP+CCICP...AA...H" + OECD_QUERY,
        "format": "sdmx",
        "freq": "M",
        "series": ("MEASURE", {"LI": "cli", "BCICP": "business_confidence", "CCICP": "consumer_confidence"}),
        "areas": {"USA": "US", "FRA": "FR", "EA20": "EA", "G4E": "EA", "CHN": "CN"},
    },
}


def _series_of(job):
    spec = job["series"]
    return [spec] if isinstance(spec, str) else list(spec[1].values())


def _catalog():
    """Série -> {jobs: requêtes qui la donnent, freq, sources} ; une série a la même fréquence dans toutes ses requêtes."""
    series = {}
    for name, job in JOBS.items():
        for key in _series_of(job):
            item = series.setdefault(key, {"jobs": [], "freq": job["freq"], "sources": []})
            if item["freq"] != job["freq"]:
                raise ValueError(f"{key} : deux fréquences")
            item["jobs"].append(name)
            if job["source"] not in item["sources"]:
                item["sources"].append(job["source"])
    return series


SERIES = _catalog()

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
    area_column = job.get("area_column", "REF_AREA")
    wanted = [area_column, "TIME_PERIOD", "OBS_VALUE"] + ([] if isinstance(spec, str) else [spec[0]])
    if any(name not in columns for name in wanted):
        raise ValueError("colonnes SDMX absentes")
    days = {}
    for row in reader:
        area = job["areas"].get((row[columns[area_column]] or "").strip())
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


def parse_world_bank(payload, job):
    """
    Réponse JSON de la Banque mondiale ([métadonnées, [observations]]) -> {(série, zone): {1er janvier: valeur}}.
    Années sans valeur ignorées. Lève ValueError si la réponse n'a pas cette forme (message d'erreur de l'API).
    """
    if not isinstance(payload, list) or len(payload) < 2 or not isinstance(payload[1], list):
        raise ValueError("réponse Banque mondiale inattendue")
    points = {}
    for item in payload[1]:
        area = job["areas"].get(str(item.get("countryiso3code") or (item.get("country") or {}).get("id") or ""))
        value = _number(item.get("value")) if item.get("value") is not None else None
        if not area or value is None:
            continue
        try:
            period = parse_period(str(item.get("date")))
        except ValueError:
            continue
        points.setdefault((job["series"], area), {})[period] = value
    return points


PARSERS = {"sdmx": parse_sdmx_csv, "json": parse_world_bank}
