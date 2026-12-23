"""
Prix du Big Mac, devise par devise : les données de l'indice Big Mac de The Economist (dépôt public
github.com/TheEconomist/big-mac-data, licence CC BY 4.0 : la source est citée sous le graphique).

Deux éditions par an (janvier et juillet). Gardé avec les autres cours (BenchmarkPrice), sous le symbole
« BIGMAC-<devise> » : un prix par édition, dans la devise du pays. Le fichier donne tout l'historique depuis 2000 ; il
remplace les prix en base. Il n'est relu que quand une nouvelle édition peut être sortie (EDITION_DAYS jours après la
dernière), au plus une fois par jour, une fois par heure après un échec. Mêmes règles que benchmarks/yahoo.py : une
erreur ne lève jamais et les prix en base restent ; coupé par BENCHMARKS_FETCH.
"""
import csv
import datetime
import io
import logging

import requests
from django.core.cache import cache
from django.db import transaction

from fx.rates import ISO_CODES

from .models import BenchmarkPrice

logger = logging.getLogger(__name__)

URL = "https://raw.githubusercontent.com/TheEconomist/big-mac-data/master/output-data/big-mac-full-index.csv"
TIMEOUT = 20
PREFIX = "BIGMAC-"
CHECKED_KEY = "bigmac-checked"
EDITION_DAYS = 180
CHECK_EVERY = 24 * 3600
RETRY_AFTER = 3600
# Devises de plusieurs pays : celui dont le prix compte (EUZ : moyenne de la zone euro)
HOME = {"EUR": "EUZ", "USD": "USA"}


def symbol_of(currency: str) -> str:
    return f"{PREFIX}{currency}"


def parse_big_mac(text: str) -> dict:
    """Fichier de The Economist -> {devise: {jour de l'édition: prix}}. Devises hors BCE ignorées. Lève si inattendu."""
    prices = {}
    for line in csv.DictReader(io.StringIO(text)):
        code = line["currency_code"]
        if code not in ISO_CODES or HOME.get(code, line["iso_a3"]) != line["iso_a3"]:
            continue
        price = float(line["local_price"] or 0)
        if price > 0:
            prices.setdefault(code, {})[datetime.date.fromisoformat(line["date"])] = price
    if "EUR" not in prices:
        raise ValueError("aucun prix de la zone euro")
    return prices


def _fetch() -> str:
    response = requests.get(URL, timeout=TIMEOUT, headers={"User-Agent": "Overfolio"})
    response.raise_for_status()
    return response.text


def update_big_mac(update, force: bool = False, today: datetime.date | None = None):
    """Relit les prix si une nouvelle édition a pu sortir ; note le résultat dans `update` (yahoo.Update)."""
    today = today or datetime.date.today()
    latest = BenchmarkPrice.objects.filter(symbol=symbol_of("EUR")).order_by("-date").values_list("date", flat=True).first()
    if not force:
        if latest is not None and (today - latest).days < EDITION_DAYS:
            return
        if not cache.add(CHECKED_KEY, 1, CHECK_EVERY):
            return
    try:
        text = _fetch()
    except Exception as exc:  # réseau, réponse HTTP en erreur
        logger.warning("Prix du Big Mac injoignables : %s", exc.__class__.__name__)
        cache.set(CHECKED_KEY, 1, RETRY_AFTER)
        update.errors[PREFIX] = "benchmarks_unreachable"
        return
    try:
        prices = parse_big_mac(text)
    except Exception as exc:
        logger.warning("Prix du Big Mac illisibles : %s", exc.__class__.__name__)
        cache.set(CHECKED_KEY, 1, RETRY_AFTER)
        update.errors[PREFIX] = "benchmarks_invalid"
        return
    rows = [
        BenchmarkPrice(symbol=symbol_of(code), date=day, close=price, currency=code)
        for code, days in prices.items()
        for day, price in days.items()
    ]
    with transaction.atomic():
        before, _ = BenchmarkPrice.objects.filter(symbol__startswith=PREFIX).delete()
        BenchmarkPrice.objects.bulk_create(rows, batch_size=2000)
    update.added[PREFIX] = len(rows) - before
