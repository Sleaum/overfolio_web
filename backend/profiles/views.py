import re
from datetime import date

from django.http import JsonResponse
from rest_framework.decorators import api_view, permission_classes

from fx.rates import ISO_CODES
from core.errors import error_response
from core.access import SignedIn

from .estate import clean_estate
from .services import current_profile
from .taxes import clean_taxes

# Au plus 200 types d'actifs, nom de 100 caractères au plus, couleur au format #rrggbb
MAX_ASSET_COLORS = 200
MAX_NAME_LENGTH = 100
COLOR = re.compile(r"^#[0-9a-f]{6}$")


def _serialize(profile):
    return {
        "asset_colors": profile.asset_colors or {},
        "theme": profile.theme,
        "chart_currencies": profile.chart_currencies or [],
        "chart_assets": profile.chart_assets,
        "display_currency": profile.display_currency or "",
        "volatility_months": profile.volatility_months or [],
        "performance_days": profile.performance_days or [],
        "snapshot_since": profile.snapshot_since or "",
        "model_target": profile.model_target or {},
        "usage_subtypes": profile.usage_subtypes,
        "goal": profile.goal or {},
        "annual_notes": profile.annual_notes or {},
        "fire": profile.fire or {},
        "estate": profile.estate or {},
        "market": profile.market or {},
        "taxes": profile.taxes or {},
        "privacy": profile.privacy,
        "language": profile.language or "",
        "updated_at": profile.updated_at.isoformat() if profile.updated_at else None,
    }


def _clean_asset_colors(value):
    """Couleurs reçues -> {type en minuscules: '#rrggbb'}, ou None si elles ne sont pas valables."""
    if not isinstance(value, dict) or len(value) > MAX_ASSET_COLORS:
        return None
    cleaned = {}
    for name, color in value.items():
        key = str(name).strip().lower()
        if not key or len(key) > MAX_NAME_LENGTH or not isinstance(color, str):
            return None
        color = color.strip().lower()
        if not COLOR.match(color):
            return None
        cleaned[key] = color
    return cleaned


THEMES = {"", "light", "dark"}
# Langues du site (frontend/src/i18n/index.js) ; "" = langue du navigateur
LANGUAGES = {"", "fr", "en", "th"}
# Périodes : (champ, plus grande valeur, nombre au plus, code d'erreur)
WINDOWS = {
    "volatility_months": (240, 12, "invalid_volatility_months"),  # Volatility, en mois (20 ans)
    "performance_days": (3650, 8, "invalid_performance_days"),  # Snapshot, en jours (10 ans)
}


def _clean_windows(value, max_value, max_count):
    """Périodes -> entiers de 1 à max_value sans doublon, triés ; None si non valables."""
    if not isinstance(value, list) or len(value) > max_count:
        return None
    numbers = set()
    for item in value:
        if isinstance(item, bool) or not isinstance(item, int) or not 1 <= item <= max_value:
            return None
        numbers.add(item)
    return sorted(numbers)
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _clean_since(value):
    """Date de « Depuis une date » (Snapshot) -> 'AAAA-MM-JJ' (années 1900 à 2200), '' pour aucune ; None si non valable."""
    if value == "":
        return ""
    if not isinstance(value, str) or not ISO_DATE.match(value):
        return None
    try:
        day = date.fromisoformat(value)
    except ValueError:
        return None
    return value if 1900 <= day.year <= 2200 else None


# Sous-types de patrimoine d'usage : au plus 50 noms de 100 caractères
MAX_USAGE = 50


def _clean_usage(value):
    """Sous-types d'usage reçus -> liste de noms, sans espaces autour ni doublon (majuscules ignorées) ; None si non
    valable. null remet la liste par défaut du site."""
    if value is None:
        return []  # marqueur : remplacé par None par l'appelant
    if not isinstance(value, list) or len(value) > MAX_USAGE:
        return None
    names, seen = [], set()
    for name in value:
        if not isinstance(name, str) or not name.strip() or len(name.strip()) > MAX_NAME_LENGTH:
            return None
        if name.strip().lower() not in seen:
            seen.add(name.strip().lower())
            names.append(name.strip())
    return names


# Objectif : bornes des montants et du rendement
GOAL_AMOUNT = 1e11
GOAL_MONTHLY = 1e9
GOAL_RATE = (-20, 50)


# Portefeuille testé du plan : « today », « target » ou « model:<clé> » (frontend/src/lib/goal.js)
PLAN_SOURCE = re.compile(r"today|target|model:[A-Za-z0-9_-]{1,40}")
# Ce que le site calcule à partir du reste (champ laissé vide dans le panneau « Ton plan »)
PLAN_SOLVE = ("amount", "date", "monthly")
GOAL_NUMBERS = {
    "amount": (0, GOAL_AMOUNT),
    "monthly": (-GOAL_MONTHLY, GOAL_MONTHLY),
    "monthlyGrowth": (-20, 30),
    "rate": GOAL_RATE,
    "inflation": (-5, 20),
    "withdrawalRate": (1, 10),
    "start": (0, GOAL_AMOUNT),
}


def _clean_goal(value):
    """Plan reçu -> {amount, date, monthly, monthlyGrowth, rate, inflation, withdrawalRate, start, source, solve, currency} (clés
    présentes seulement) ; {} l'efface ; None si non valable."""
    if not isinstance(value, dict) or not value.keys() <= {*GOAL_NUMBERS, "date", "source", "solve", "currency"}:
        return None
    goal = {}
    for key, (low, high) in GOAL_NUMBERS.items():
        if key in value:
            if value[key] is not None and not _number(value[key], low, high):
                return None
            goal[key] = value[key]
    if "date" in value:
        if value["date"] is not None and not _clean_since(value["date"]):
            return None
        goal["date"] = value["date"]
    if "source" in value:
        if value["source"] is not None and not (isinstance(value["source"], str) and PLAN_SOURCE.fullmatch(value["source"])):
            return None
        goal["source"] = value["source"]
    if "solve" in value:
        if value["solve"] is not None and value["solve"] not in PLAN_SOLVE:
            return None
        goal["solve"] = value["solve"]
    if "currency" in value:
        code = value["currency"]
        if not isinstance(code, str) or (code and code.strip().upper() not in ISO_CODES):
            return None
        goal["currency"] = code.strip().upper()
    return goal


# Réglages de Plan > FIRE : bornes de chaque valeur (None accepté partout) ; entiers pour les années et l'âge
FIRE_FIELDS = {
    "expenses": (0, 1e9, False),
    "withdrawalRate": (1, 10, False),
    "inflation": (-5, 20, False),
    "birthYear": (1900, 2100, True),
    "pensionAge": (40, 80, True),
    "partTime": (0, 1e8, False),
    "pension": (0, 1e7, False),
    "pensionYield": (-5, 20, False),
    "pensionHorizon": (60, 120, True),
}
# Retraite selon l'âge de départ : au plus 20 âges (40 à 80 ans), un montant mensuel chacun ; date du premier départ
FIRE_PENSIONS_MAX = 20
FIRE_PENSION_AGES = (40, 80)
MONTH = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


def _clean_hidden_ages(value):
    """[65, 69] -> mêmes âges (40 à 80 ans, entiers, sans doublon, triés) ; None si non valables."""
    if not isinstance(value, list) or len(value) > FIRE_PENSIONS_MAX:
        return None
    if not all(isinstance(age, int) and not isinstance(age, bool) and FIRE_PENSION_AGES[0] <= age <= FIRE_PENSION_AGES[1] for age in value):
        return None
    return sorted(set(value))


def _clean_pensions(value):
    """{"64": 1500, …} -> mêmes paires (âge en texte, montant mensuel 0 à 1e7) ; None si non valables."""
    if not isinstance(value, dict) or len(value) > FIRE_PENSIONS_MAX:
        return None
    pensions = {}
    for age, amount in value.items():
        if not isinstance(age, str) or not age.isdigit() or not FIRE_PENSION_AGES[0] <= int(age) <= FIRE_PENSION_AGES[1]:
            return None
        if not _number(amount, 0, 1e7):
            return None
        pensions[str(int(age))] = amount
    return pensions


def _clean_fire(value):
    """Réglages FIRE reçus -> mêmes clés (présentes seulement) ; {} les efface ; None si non valables. Nombres de
    FIRE_FIELDS ; `pensions` : montant mensuel par âge de départ ; `pensionStart` : date du premier départ (AAAA-MM) ;
    `pensionHidden` : âges de départ décochés sur le graphique (les autres sont affichés)."""
    if not isinstance(value, dict) or not value.keys() <= FIRE_FIELDS.keys() | {"pensions", "pensionStart", "pensionHidden"}:
        return None
    fire = {}
    for key, raw in value.items():
        if key == "pensions":
            pensions = None if raw is None else _clean_pensions(raw)
            if raw is not None and pensions is None:
                return None
            fire[key] = pensions
            continue
        if key == "pensionHidden":
            hidden = _clean_hidden_ages(raw) if raw is not None else None
            if raw is not None and hidden is None:
                return None
            fire[key] = hidden
            continue
        if key == "pensionStart":
            if raw is not None and not (isinstance(raw, str) and MONTH.match(raw)):
                return None
            fire[key] = raw
            continue
        low, high, whole = FIRE_FIELDS[key]
        if raw is not None and (not _number(raw, low, high) or (whole and not isinstance(raw, int))):
            return None
        fire[key] = raw
    return fire


# Notes de Annual review : au plus 100 années, 5 000 caractères par note
NOTES_YEARS = (1900, 2200)
MAX_NOTES = 100
MAX_NOTE_LENGTH = 5000


MARKET_LIMITS = {"mu": (-20, 50), "fees": (0, 10)}
MARKET_ENTRIES = 200


def _clean_market_entries(value):
    """{nom: {"mu"?, "fees"?}} -> mêmes entrées sans les vides ; None si non valables."""
    if not isinstance(value, dict) or len(value) > MARKET_ENTRIES:
        return None
    entries = {}
    for name, raw in value.items():
        if not name or len(name) > 80 or not isinstance(raw, dict) or not raw.keys() <= MARKET_LIMITS.keys():
            return None
        entry = {}
        for key, number in raw.items():
            if number is None:
                continue
            if not _number(number, *MARKET_LIMITS[key]):
                return None
            entry[key] = number
        if entry:
            entries[name] = entry
    return entries


def _clean_market(value):
    """Hypothèses de marché reçues -> {"assets": …, "subs": …} (parties non vides) ; {} les efface ; None si non valables."""
    if not isinstance(value, dict) or not value.keys() <= {"assets", "subs"}:
        return None
    market = {}
    assets = _clean_market_entries(value.get("assets") or {})
    subs = value.get("subs") or {}
    if assets is None or not isinstance(subs, dict) or len(subs) > MARKET_ENTRIES:
        return None
    if assets:
        market["assets"] = assets
    cleaned = {name: _clean_market_entries(entries) for name, entries in subs.items()}
    if any(entries is None for entries in cleaned.values()):
        return None
    cleaned = {name: entries for name, entries in cleaned.items() if entries}
    if cleaned:
        market["subs"] = cleaned
    return market


def _clean_annual_notes(value):
    """Notes reçues -> {"2025": "texte"} (notes vides retirées), ou None si elles ne sont pas valables."""
    if not isinstance(value, dict) or len(value) > MAX_NOTES:
        return None
    notes = {}
    for year, text in value.items():
        if not isinstance(year, str) or not re.fullmatch(r"\d{4}", year) or not NOTES_YEARS[0] <= int(year) <= NOTES_YEARS[1]:
            return None
        if not isinstance(text, str) or len(text) > MAX_NOTE_LENGTH:
            return None
        if text.strip():
            notes[year] = text
    return notes


# Cible de Plan > Allocation : années possibles, nombre de lignes au plus par répartition
TARGET_YEARS = (2000, 2200)
TARGET_BASES = {"types", "classes"}
MAX_TARGET_ITEMS = 60


def _number(value, low, high):
    return not isinstance(value, bool) and isinstance(value, (int, float)) and low <= value <= high


def _clean_shares(value, high=100):
    """{nom: pourcentage de 0 à 100 (ou montant de 0 à `high`)} -> même chose, nom nettoyé ; None si non valable."""
    if not isinstance(value, dict) or len(value) > MAX_TARGET_ITEMS:
        return None
    cleaned = {}
    for name, share in value.items():
        key = str(name).strip()
        if not key or len(key) > MAX_NAME_LENGTH or not _number(share, 0, high):
            return None
        cleaned[key] = round(float(share), 2)
    return cleaned


# Patrimoine d'usage visé : montant par type d'actif au plus, inflation en % par an
MAX_USAGE_AMOUNT = 1e11
USAGE_INFLATION = (-5, 20)


def _clean_target(value):
    """
    Cible reçue -> {year, basis, types, classes, monthly, rate, monthlyEnd, withdrawal, withdrawalStart,
    withdrawalGrowth, usageTargets, usageInflation, usageYear, split, lastAge} ; {} pour l'effacer ; None si non valable.
    `split` : part de chaque actif dans les versements de Your plan, en % ({} : la cible) ; `lastAge` : âge jusqu'auquel
    l'argent doit durer (40 à 130, None = 95).
    `usageTargets` : patrimoine d'usage visé, un montant en monnaie d'aujourd'hui par type d'actif (0 à 1e11 ; absent =
    son montant d'aujourd'hui) ; `usageInflation` : inflation en % par an pour l'ajuster (-5 à 20, None = aucune) ;
    `usageYear` : son année cible (None = celle de la cible). `rate` : rendement annuel moyen en % (intérêts composés
    de Plan > Allocation), de -20 à 50 ; `monthlyEnd` : dernière année de versements ; `withdrawal` : retrait par an (0 à
    1e9) ; `withdrawalStart` : première année de retrait ; `withdrawalGrowth` : hausse annuelle du retrait en %, de -10
    à 20. Chacun peut être None.
    """
    if not isinstance(value, dict):
        return None
    if not value:
        return {}
    year, basis, monthly = value.get("year"), value.get("basis"), value.get("monthly")
    types, classes = _clean_shares(value.get("types", {})), _clean_shares(value.get("classes", {}))
    usage_targets = _clean_shares(value.get("usageTargets", {}), MAX_USAGE_AMOUNT)
    usage_inflation, usage_year = value.get("usageInflation"), value.get("usageYear")
    if not (isinstance(year, int) and _number(year, *TARGET_YEARS)) or basis not in TARGET_BASES:
        return None
    rate = value.get("rate")
    if types is None or classes is None or not (monthly is None or _number(monthly, 0, 1e9)):
        return None
    if not (rate is None or _number(rate, -20, 50)):
        return None
    if usage_targets is None or not (usage_inflation is None or _number(usage_inflation, *USAGE_INFLATION)):
        return None
    if not (usage_year is None or (isinstance(usage_year, int) and _number(usage_year, *TARGET_YEARS))):
        return None
    # Fin des versements, retrait annuel, première année de retrait, hausse annuelle du retrait
    flows = {
        "monthlyEnd": (value.get("monthlyEnd"), lambda v: isinstance(v, int) and _number(v, *TARGET_YEARS)),
        "withdrawal": (value.get("withdrawal"), lambda v: _number(v, 0, 1e9)),
        "withdrawalStart": (value.get("withdrawalStart"), lambda v: isinstance(v, int) and _number(v, *TARGET_YEARS)),
        "withdrawalGrowth": (value.get("withdrawalGrowth"), lambda v: _number(v, -10, 20)),
    }
    if any(v is not None and not ok(v) for v, ok in flows.values()):
        return None
    split, last_age = _clean_shares(value.get("split", {})), value.get("lastAge")
    if split is None or not (last_age is None or (isinstance(last_age, int) and _number(last_age, 40, 130))):
        return None
    cleaned = {"year": year, "basis": basis, "types": types, "classes": classes, "monthly": monthly, "rate": rate}
    usage = {"usageTargets": usage_targets, "usageInflation": usage_inflation, "usageYear": usage_year}
    return {**cleaned, **{key: v for key, (v, _) in flows.items()}, **usage, "split": split, "lastAge": last_age}


CURRENCY_CODE = re.compile(r"^[A-Z]{3}$")
MAX_CURRENCIES = 40


def _clean_currencies(value):
    """Devises reçues -> liste de codes ISO (« EUR »…), sans doublon, dans l'ordre ; None si non valable."""
    if not isinstance(value, list) or len(value) > MAX_CURRENCIES:
        return None
    codes = []
    for code in value:
        if not isinstance(code, str) or not CURRENCY_CODE.match(code.strip().upper()):
            return None
        code = code.strip().upper()
        if code not in codes:
            codes.append(code)
    return codes


ASSET_ID = re.compile(r"^[a-z0-9_-]{1,30}$")
MAX_CHART_ASSETS = 20


def _clean_assets(value):
    """Actifs de « Patrimoine par devise » reçus -> identifiants (« gold »…) sans doublon ; None si non valable."""
    if not isinstance(value, list) or len(value) > MAX_CHART_ASSETS:
        return None
    if not all(isinstance(item, str) and ASSET_ID.match(item) for item in value):
        return None
    return list(dict.fromkeys(value))


@api_view(["GET", "PUT"])
@permission_classes([SignedIn])  # ouvert aux membres (réglages, menu du compte) : core/access.py
def profile_detail(request):
    """
    GET /api/profile/ : réglages gardés en base (profil du compte connecté).
    PUT /api/profile/ : enregistre ce qui est envoyé, le reste ne change pas :
      {"asset_colors": {"crypto": "#f9ab00"}} couleurs des types d'actifs (remplacées en entier ; {} = par défaut) ;
      {"theme": "dark"}                   mode ("light", "dark", ou "" pour suivre le système) ;
      {"chart_currencies": ["EUR", "THB"]} devises de « Patrimoine par devise » ([] = toutes) ;
      {"chart_assets": ["gold"]}          actifs en courbes de « Patrimoine par devise » ([] = aucun ; null = ceux
                                          du site par défaut) ;
      {"display_currency": "THB"}         devise des pages Charts et Plan ("" = euro) ;
      {"volatility_months": [1, 3, 6]}    périodes de Volatility, en mois ([] = 1, 3 et 12) ;
      {"performance_days": [30, 90]}      périodes de « Variation par sous-type » (Snapshot), en jours ;
      {"snapshot_since": "2026-03-01"}    date de départ de « Depuis une date » (Snapshot ; "" = aucune) ;
      {"model_target": {…}}               cible de Plan > Allocation (voir _clean_target ; {} = effacée) ;
      {"usage_subtypes": ["Residence"]}   sous-types de patrimoine d'usage (Snapshot, Target ; [] = aucun ;
                                          null = liste par défaut du site) ;
      {"goal": {"amount": 500000, …}}     ton objectif (voir _clean_goal ; {} = effacé) ;
      {"annual_notes": {"2025": "…"}}     tes décisions pour l'année suivante, une note par année (Annual review ;
                                          remplacées en entier, une note vide est retirée) ;
      {"fire": {"expenses": 30000, …}}    réglages de Plan > FIRE (voir _clean_fire ; {} = effacés) ;
      {"estate": {"status": "married", …}} réglages de Plan > Estate (voir estate.py ; {} = effacés) ;
      {"market": {"assets": {"fiat": {"mu": 3}}}} hypothèses de marché (voir _clean_market ; {} = effacées) ;
      {"taxes": {"years": {"2026": {…}}}} page Taxes : revenus et situation par année (voir taxes.py ; {} = effacés) ;
      {"privacy": true}                   montants masqués (bouton Privacy du menu du compte) ;
      {"language": "en"}                  langue du site ("fr", "en", "th", ou "" pour celle du navigateur).
    Avec une session ouverte, le jeton CSRF est exigé (en-tête X-CSRFToken).
    """
    profile = current_profile(request)
    if request.method == "PUT":
        body = request.data if isinstance(request.data, dict) else {}
        fields = []
        if "theme" in body or not body.keys() & {"asset_colors", "chart_currencies", "chart_assets", "display_currency", "model_target", "usage_subtypes", "goal", "annual_notes", "fire", "estate", "market", "taxes", "privacy", "language", "snapshot_since", *WINDOWS}:
            theme = body.get("theme")
            if theme not in THEMES:
                return error_response("Mode d'affichage non valable", "invalid_theme", 400)
            profile.theme = theme
            fields.append("theme")
        if "asset_colors" in body:
            colors = _clean_asset_colors(body.get("asset_colors"))
            if colors is None:
                return error_response("Couleurs des actifs non valables", "invalid_asset_colors", 400)
            profile.asset_colors = colors
            fields.append("asset_colors")
        if "chart_currencies" in body:
            currencies = _clean_currencies(body.get("chart_currencies"))
            if currencies is None:
                return error_response("Devises non valables", "invalid_currencies", 400)
            profile.chart_currencies = currencies
            fields.append("chart_currencies")
        if "chart_assets" in body:
            chosen = body.get("chart_assets")
            if chosen is not None:
                chosen = _clean_assets(chosen)
                if chosen is None:
                    return error_response("Actifs non valables", "invalid_chart_assets", 400)
            profile.chart_assets = chosen
            fields.append("chart_assets")
        if "display_currency" in body:
            code = body.get("display_currency")
            code = code.strip().upper() if isinstance(code, str) else None
            if code is None or (code and code not in ISO_CODES):
                return error_response("Devise non valable", "invalid_currency", 400)
            profile.display_currency = code
            fields.append("display_currency")
        for field, (max_value, max_count, code) in WINDOWS.items():
            if field in body:
                numbers = _clean_windows(body.get(field), max_value, max_count)
                if numbers is None:
                    return error_response("Périodes non valables", code, 400)
                setattr(profile, field, numbers)
                fields.append(field)
        if "snapshot_since" in body:
            since = _clean_since(body.get("snapshot_since"))
            if since is None:
                return error_response("Date de départ non valable", "invalid_snapshot_since", 400)
            profile.snapshot_since = since
            fields.append("snapshot_since")
        if "model_target" in body:
            target = _clean_target(body.get("model_target"))
            if target is None:
                return error_response("Cible non valable", "invalid_model_target", 400)
            profile.model_target = target
            fields.append("model_target")
        if "usage_subtypes" in body:
            names = _clean_usage(body.get("usage_subtypes"))
            if names is None:
                return error_response("Sous-types d'usage non valables", "invalid_usage_subtypes", 400)
            profile.usage_subtypes = None if body.get("usage_subtypes") is None else names
            fields.append("usage_subtypes")
        if "goal" in body:
            goal = _clean_goal(body.get("goal"))
            if goal is None:
                return error_response("Objectif non valable", "invalid_goal", 400)
            profile.goal = goal
            fields.append("goal")
        if "annual_notes" in body:
            notes = _clean_annual_notes(body.get("annual_notes"))
            if notes is None:
                return error_response("Notes non valables", "invalid_annual_notes", 400)
            profile.annual_notes = notes
            fields.append("annual_notes")
        if "market" in body:
            market = _clean_market(body.get("market"))
            if market is None:
                return error_response("Hypothèses de marché non valables", "invalid_market", 400)
            profile.market = market
            fields.append("market")
        if "fire" in body:
            fire = _clean_fire(body.get("fire"))
            if fire is None:
                return error_response("Réglages FIRE non valables", "invalid_fire", 400)
            profile.fire = fire
            fields.append("fire")
        if "estate" in body:
            estate = clean_estate(body.get("estate"))
            if estate is None:
                return error_response("Réglages de transmission non valables", "invalid_estate", 400)
            profile.estate = estate
            fields.append("estate")
        if "taxes" in body:
            taxes = clean_taxes(body.get("taxes"))
            if taxes is None:
                return error_response("Réglages d'impôt non valables", "invalid_taxes", 400)
            profile.taxes = taxes
            fields.append("taxes")
        if "privacy" in body:
            if not isinstance(body.get("privacy"), bool):
                return error_response("Choix Privacy non valable", "invalid_privacy", 400)
            profile.privacy = body["privacy"]
            fields.append("privacy")
        if "language" in body:
            if body.get("language") not in LANGUAGES:
                return error_response("Langue non valable", "invalid_language", 400)
            profile.language = body["language"]
            fields.append("language")
        profile.save(update_fields=[*fields, "updated_at"])
    return JsonResponse(_serialize(profile))
