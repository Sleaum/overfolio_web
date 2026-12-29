"""
Mise à jour des positions des investisseurs légendaires (legends/investors.py) depuis la SEC, à la demande de la page
(GET /api/legends/) ou par la commande update_legends. La liste des déclarations de chacun est relue au plus une fois
par jour (une fois par heure après un échec) ; une déclaration n'est téléchargée que si elle est nouvelle, donc environ
quatre fois par an. SEC injoignable ou fichier illisible : les positions déjà connues restent.

La SEC demande à chaque programme de donner une adresse de contact : SEC_CONTACT dans le .env. Vide : rien n'est lu,
la page montre les positions livrées avec le site (legends/seed.json). Coupé par LEGENDS_FETCH (faux dans les tests).
"""
import datetime
import json
import logging
import time
from functools import lru_cache
from pathlib import Path

import requests
from django.conf import settings
from django.utils import timezone

from .investors import INVESTORS
from .models import LegendCheck, LegendReport
from .sec import SUBMISSIONS, TICKERS, filing_url, list_reports, merge_filings, name_lines, parse_filing, ticker_index

logger = logging.getLogger(__name__)

TIMEOUT = 8  # secondes
CHECK_EVERY = datetime.timedelta(days=1)
RETRY_AFTER = datetime.timedelta(hours=1)
BUDGET = 12  # secondes au plus par affichage de la page (gunicorn coupe à 30) ; la suite à l'affichage suivant
PAUSE = 0.15  # secondes entre deux requêtes : la SEC en accepte dix par seconde
SEED = Path(__file__).with_name("seed.json")


class Session:
    """Requêtes à la SEC : adresse de contact, pause entre deux requêtes, symboles boursiers lus une fois au plus."""

    def __init__(self):
        self.http = requests.Session()
        self.http.headers["User-Agent"] = f"Overfolio {settings.SEC_CONTACT}"
        self._index = None

    def get(self, url):
        time.sleep(PAUSE)
        response = self.http.get(url, timeout=TIMEOUT)
        response.raise_for_status()
        return response

    def index(self):
        if self._index is None:
            self._index = ticker_index(self.get(TICKERS).json())
        return self._index


@lru_cache(maxsize=1)
def seed_reports():
    """Positions livrées avec le site : {investisseur: [LegendReport non enregistrés]}, du plus récent au plus ancien."""
    data = json.loads(SEED.read_text(encoding="utf-8"))
    date = datetime.date.fromisoformat
    return {
        key: [LegendReport(investor=key, period=date(r["period"]), filed=date(r["filed"]), accessions=r["accessions"], lines=r["lines"]) for r in reports]
        for key, reports in data.items()
    }


def reports_of(investor):
    """Les deux derniers trimestres connus d'un investisseur, en base ou livrés avec le site, le plus récent d'abord."""
    known = {report.period: report for report in seed_reports().get(investor, [])}
    known.update({report.period: report for report in LegendReport.objects.filter(investor=investor).order_by("-period")[:2]})
    return [known[period] for period in sorted(known, reverse=True)[:2]]


def _refresh(investor, session):
    """Enregistre les trimestres nouveaux ou rectifiés ; renvoie leur nombre."""
    cik = INVESTORS[investor]["cik"]
    known = {report.period: report.accessions for report in reports_of(investor)}
    count = 0
    for period, filings in list_reports(session.get(SUBMISSIONS.format(cik=cik)).json()):
        accessions = [accession for _, accession in filings]
        if known.get(period) == accessions:
            continue
        lines = merge_filings([parse_filing(session.get(filing_url(cik, accession)).text) for accession in accessions])
        if not lines:
            raise ValueError("aucune position")
        LegendReport.objects.update_or_create(
            investor=investor,
            period=period,
            defaults={"filed": filings[-1][0], "accessions": accessions, "lines": name_lines(lines, session.index())},
        )
        count += 1
    return count


def update_legends(force=False, now=None, budget=BUDGET):
    """
    Vérifie les investisseurs qui ne l'ont pas été depuis un jour. Ne lève jamais : renvoie {investisseur: code
    d'erreur, ou nombre de trimestres enregistrés}, sans ceux déjà à jour. `budget` : None, sans limite de temps.
    """
    if not settings.LEGENDS_FETCH or not settings.SEC_CONTACT:
        return {}
    start = time.monotonic()
    now = now or timezone.now()
    checks = {check.investor: check for check in LegendCheck.objects.all()}
    result, session = {}, Session()
    for investor in INVESTORS:
        check = checks.get(investor)
        if not force and check and check.checked_at and now - check.checked_at < (RETRY_AFTER if check.error else CHECK_EVERY):
            continue
        if budget is not None and time.monotonic() - start > budget:
            break
        # Noté avant la lecture : une autre demande pendant ce temps n'interroge pas la SEC une seconde fois
        LegendCheck.objects.update_or_create(investor=investor, defaults={"checked_at": now})
        error = ""
        try:
            result[investor] = _refresh(investor, session)
        except requests.RequestException as exc:
            error = "legends_unreachable"
            logger.warning("Déclarations de %s injoignables : %s", investor, exc.__class__.__name__)
        except Exception as exc:  # format inattendu
            error = "legends_invalid"
            logger.warning("Déclarations de %s illisibles : %s", investor, exc.__class__.__name__)
        if error:
            result[investor] = error
        LegendCheck.objects.filter(investor=investor).update(error=error, **({} if error else {"updated_at": now}))
        if error == "legends_unreachable" and budget is not None:
            break  # la SEC ne répond pas : la page n'attend pas une fois par investisseur
    return result
