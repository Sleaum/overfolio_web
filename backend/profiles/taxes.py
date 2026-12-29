"""
Réglages de la page Taxes (Charts > Performance > Taxes), gardés sur le profil (`taxes`) :
{"country": "FR", "years": {"2026": {"situation", "parts", "salary1", …}}, "ignored": ["2026-11|ligne"]}.

- `years` : ce que la personne a saisi pour chaque année de revenus, en euros (cases de la déclaration 2042) ;
- `ignored` : baisses de quantité qu'elle a marquées « Ce n'est pas une vente ».
Même schéma que frontend/src/lib/taxSettings.js. Aucun montant n'est écrit dans les journaux.
"""
import re

COUNTRIES = {"FR"}
SITUATIONS = {"single", "couple"}
AMOUNTS = {
    "salary1", "salary2", "pension1", "pension2", "costs1", "costs2",
    "withheld", "prepaid", "bankSocial", "credits",
}
MAX_AMOUNT = 1e9
PARTS = (1, 20)
MAX_YEARS = 30
MAX_IGNORED = 500
MAX_ID_LENGTH = 400
YEAR = re.compile(r"^(19|20|21)\d{2}$")


def _number(value, low, high):
    return not isinstance(value, bool) and isinstance(value, (int, float)) and low <= value <= high


def _clean_year(value):
    if not isinstance(value, dict) or not value.keys() <= AMOUNTS | {"situation", "parts"}:
        return None
    cleaned = {}
    for key, raw in value.items():
        if raw is None:
            continue
        if key == "situation":
            if not isinstance(raw, str) or raw not in SITUATIONS:
                return None
        elif key == "parts":
            if not _number(raw, *PARTS) or raw * 4 != int(raw * 4):  # quarts de part (résidence alternée)
                return None
        elif not _number(raw, 0, MAX_AMOUNT):
            return None
        cleaned[key] = raw
    return cleaned


def clean_taxes(value):
    """Réglages reçus -> mêmes réglages sans les valeurs vides ; {} les efface ; None s'ils ne sont pas valables."""
    if not isinstance(value, dict) or not value.keys() <= {"country", "years", "ignored"}:
        return None
    taxes = {}
    if "country" in value:
        if not isinstance(value["country"], str) or value["country"] not in COUNTRIES:
            return None
        taxes["country"] = value["country"]
    years = value.get("years", {})
    if not isinstance(years, dict) or len(years) > MAX_YEARS:
        return None
    cleaned = {}
    for year, raw in years.items():
        entry = _clean_year(raw) if YEAR.match(year) else None
        if entry is None:
            return None
        if entry:
            cleaned[year] = entry
    if cleaned:
        taxes["years"] = cleaned
    ignored = value.get("ignored", [])
    if not isinstance(ignored, list) or len(ignored) > MAX_IGNORED:
        return None
    if not all(isinstance(item, str) and 0 < len(item) <= MAX_ID_LENGTH for item in ignored):
        return None
    if ignored:
        taxes["ignored"] = list(dict.fromkeys(ignored))
    return taxes
