"""
Mise à jour des indicateurs de la rubrique Macro (macro/sources.py) : chaque requête est relue au plus une fois par
jour (une fois par heure après un échec), à la demande de la page (GET /api/macro/) ou par la commande update_macro.
Les valeurs de la requête remplacent les anciennes depuis sa première période : une valeur révisée par la source est
corrigée. Source injoignable ou réponse illisible : les valeurs en base restent, et Update.error le dit à la page.
Coupé par le réglage MACRO_FETCH (faux dans les tests).
"""
import datetime
import logging
from dataclasses import dataclass, field

import requests
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .models import MacroFetch, MacroPoint
from .sources import JOBS, PARSERS, SERIES

logger = logging.getLogger(__name__)

TIMEOUT = 20  # secondes
CHECK_EVERY = datetime.timedelta(days=1)
RETRY_AFTER = datetime.timedelta(hours=1)
HEADERS = {"User-Agent": "Overfolio (indicateurs macroéconomiques publics)", "Accept": "text/csv, application/json, */*"}


@dataclass
class Update:
    added: dict = field(default_factory=dict)  # requête -> valeurs enregistrées
    errors: dict = field(default_factory=dict)  # requête -> macro_unreachable | macro_invalid

    @property
    def error(self):
        """Un code pour le site : injoignable si une source l'était, sinon illisible, sinon ''."""
        codes = set(self.errors.values())
        return "macro_unreachable" if "macro_unreachable" in codes else next(iter(codes), "")


def _fetch(job):
    response = requests.get(job["url"], timeout=TIMEOUT, headers=HEADERS)
    response.raise_for_status()
    return response.text if job["format"] == "sdmx" else response.json()


def _save(points):
    """{(série, zone): {période: valeur}} -> base, en remplaçant les valeurs depuis la première période reçue."""
    count = 0
    with transaction.atomic():
        for (series, area), values in points.items():
            if not values:
                continue
            MacroPoint.objects.filter(series=series, area=area, period__gte=min(values)).delete()
            MacroPoint.objects.bulk_create(
                [MacroPoint(series=series, area=area, period=period, value=value) for period, value in values.items()],
                batch_size=2000,
            )
            count += len(values)
    return count


def update_job(name, update, force=False, now=None):
    """Relit la requête `name` si elle n'a pas été lue depuis un jour ; ne lève jamais (voir update.errors)."""
    now = now or timezone.now()
    state = MacroFetch.objects.filter(job=name).first()
    if not force and state and state.checked_at and now - state.checked_at < (RETRY_AFTER if state.error else CHECK_EVERY):
        if state.error:
            update.errors[name] = state.error
        return
    # Noté avant la lecture : une autre demande pendant ce temps n'interroge pas la source une seconde fois
    MacroFetch.objects.update_or_create(job=name, defaults={"checked_at": now})
    job = JOBS[name]
    try:
        payload = _fetch(job)
    except Exception as exc:  # réseau, réponse HTTP en erreur, JSON illisible
        logger.warning("Indicateurs %s injoignables : %s", name, exc.__class__.__name__)
        update.errors[name] = "macro_unreachable"
    else:
        try:
            points = PARSERS[job["format"]](payload, job)
            if not points:
                raise ValueError("aucune valeur")
            update.added[name] = _save(points)
        except Exception as exc:
            logger.warning("Indicateurs %s illisibles : %s", name, exc.__class__.__name__)
            update.errors[name] = "macro_invalid"
    MacroFetch.objects.filter(job=name).update(
        error=update.errors.get(name, ""), **({} if name in update.errors else {"updated_at": now})
    )


def update_macro(series=None, force=False, now=None):
    """Relit les requêtes qui donnent `series` (toutes par défaut). Ne lève jamais : voir Update.error."""
    update = Update()
    if not getattr(settings, "MACRO_FETCH", True):
        return update
    names = dict.fromkeys(name for key in series for name in SERIES[key]["jobs"]) if series else JOBS
    for name in names:
        update_job(name, update, force=force, now=now)
    return update
