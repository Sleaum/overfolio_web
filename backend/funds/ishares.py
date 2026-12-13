"""
Composition des indices du catalogue (funds/catalog.py), lue dans le fichier des positions d'un ETF iShares qui les
réplique : https://www.ishares.com/us/products/<numéro>/x/latest-holdings.csv (public, sans clé, mis à jour chaque
jour de bourse par BlackRock). On n'en garde que les parts par pays (colonne Location) et par secteur (Sector), actions
seulement : liquidités, futures et change sont écartés, puis les parts ramenées à 100 %.

update_funds() : au plus une lecture par indice toutes les REFRESH_EVERY secondes (sauf force=True). Une erreur
(réseau, fichier illisible) ne lève jamais : elle est renvoyée dans le résultat, la composition déjà en base reste.
Si BlackRock change son adresse ou ses colonnes, seuls HOLDINGS_URL et parse_holdings sont à revoir.
Le téléchargement peut être coupé par le réglage FUNDS_FETCH (False dans les tests : core/test_runner.py).
"""
import csv
import datetime
import logging
from collections import defaultdict
from dataclasses import dataclass, field

import requests
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .catalog import FUNDS
from .models import Fund, FundExposure

logger = logging.getLogger(__name__)

HOLDINGS_URL = "https://www.ishares.com/us/products/{product}/x/latest-holdings.csv"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; Overfolio)", "Accept": "text/csv,*/*"}
TIMEOUT = 30
REFRESH_EVERY = 600  # secondes : deux clics rapprochés ne relisent pas tout


class HoldingsError(ValueError):
    pass


@dataclass
class Holdings:
    source: str
    as_of: datetime.date | None
    count: int
    areas: dict  # nom -> part (somme 1)
    sectors: dict


@dataclass
class Update:
    updated: list = field(default_factory=list)  # clés relues
    errors: dict = field(default_factory=dict)  # clé -> funds_unreachable | funds_invalid

    @property
    def error(self):
        codes = set(self.errors.values())
        return "funds_unreachable" if "funds_unreachable" in codes else next(iter(codes), "")


def _number(text) -> float:
    return float(str(text).replace(",", "").strip())


def _as_of(lines) -> datetime.date | None:
    for line in lines[:12]:
        if line.lower().startswith("fund holdings as of"):
            text = line.split(",", 1)[1].strip().strip('"')
            try:
                return datetime.datetime.strptime(text, "%b %d, %Y").date()
            except ValueError:
                return None
    return None


def parse_holdings(text: str) -> Holdings:
    """Fichier des positions iShares -> parts par pays et par secteur des actions. Lève HoldingsError si inattendu."""
    lines = text.lstrip("﻿").splitlines()
    start = next((i for i, line in enumerate(lines) if line.startswith("Ticker,")), None)
    if start is None:
        raise HoldingsError("en-tête des positions introuvable")
    reader = csv.DictReader(lines[start:])
    columns = reader.fieldnames or []
    weight_key = next((name for name in columns if name.startswith("Weight")), None)
    area_key = next((name for name in columns if name.startswith("Location")), None)
    if not weight_key or not area_key or "Sector" not in columns or "Asset Class" not in columns:
        raise HoldingsError("colonnes Weight, Location, Sector ou Asset Class absentes")
    areas, sectors = defaultdict(float), defaultdict(float)
    count = 0
    for row in reader:
        if (row.get("Asset Class") or "").strip().lower() != "equity":
            continue  # liquidités, futures, change ; et le texte légal en fin de fichier
        try:
            weight = _number(row[weight_key])
        except (TypeError, ValueError):
            continue
        if weight <= 0:
            continue
        areas[(row.get(area_key) or "").strip() or "-"] += weight
        sectors[(row.get("Sector") or "").strip() or "-"] += weight
        count += 1
    total = sum(areas.values())
    if not count or total <= 0:
        raise HoldingsError("aucune action")
    share = lambda values: {name: value / total for name, value in values.items()}  # noqa: E731
    return Holdings(lines[0].strip().strip('"').strip(","), _as_of(lines), count, share(areas), share(sectors))


def _fetch(product: int) -> str:
    response = requests.get(HOLDINGS_URL.format(product=product), headers=HEADERS, timeout=TIMEOUT)
    response.raise_for_status()
    return response.content.decode("utf-8-sig", errors="replace")


@transaction.atomic
def store(key: str, holdings: Holdings) -> Fund:
    fund, _ = Fund.objects.get_or_create(key=key)
    fund.source, fund.as_of, fund.holdings = holdings.source[:200], holdings.as_of, holdings.count
    fund.save()
    fund.exposures.all().delete()
    FundExposure.objects.bulk_create(
        [FundExposure(fund=fund, dimension=FundExposure.AREA, name=name[:120], weight=weight) for name, weight in holdings.areas.items()]
        + [FundExposure(fund=fund, dimension=FundExposure.SECTOR, name=name[:120], weight=weight) for name, weight in holdings.sectors.items()]
    )
    return fund


def update_funds(keys=None, force: bool = False) -> Update:
    """Relit la composition des indices `keys` (tous par défaut). Ne lève jamais : voir Update.error."""
    update = Update()
    if not getattr(settings, "FUNDS_FETCH", True):
        return update
    recent = timezone.now() - datetime.timedelta(seconds=REFRESH_EVERY)
    for key in keys or FUNDS:
        if not force and Fund.objects.filter(key=key, updated_at__gte=recent, holdings__gt=0).exists():
            continue
        try:
            text = _fetch(FUNDS[key]["product"])
        except Exception as exc:  # réseau, réponse HTTP en erreur
            logger.warning("Composition de %s injoignable : %s", key, exc.__class__.__name__)
            update.errors[key] = "funds_unreachable"
            continue
        try:
            holdings = parse_holdings(text)
        except Exception as exc:
            logger.warning("Composition de %s illisible : %s", key, exc)
            update.errors[key] = "funds_invalid"
            continue
        store(key, holdings)
        update.updated.append(key)
    return update
