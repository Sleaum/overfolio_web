"""
Réglages de Models > Estate (la transmission de ton patrimoine), gardés sur le profil (champ `estate`) : schéma et
validation. Le même schéma est dans frontend/src/lib/estateSettings.js (ESTATE_SCHEMA) : les garder identiques.

Chaque clé du schéma a une forme :
  ("bool",)                       vrai ou faux ;
  ("number", min, max)            nombre entre min et max ;
  ("int", min, max)               nombre entier entre min et max ;
  ("choice", (valeurs…))          une des valeurs ;
  ("text", longueur)              texte d'au plus `longueur` caractères ;
  ("note", longueur)              texte d'au plus `longueur` caractères, refusé s'il ressemble à un secret (une phrase
                                  de récupération de 12 mots ou plus, une clé ou un jeton de 32 caractères ou plus) :
                                  le dossier de transmission dit où trouver les choses, jamais les secrets eux-mêmes ;
  ("date",)                       date AAAA-MM-JJ ;
  ("list", nombre, forme)         liste d'au plus `nombre` éléments de la même forme ;
  ("object", {clé: forme})        objet dont chaque clé est facultative (une valeur null est retirée) ;
  ("map", nombre, longueur, forme) objet d'au plus `nombre` clés libres (texte d'au plus `longueur` caractères).
"""

import re

DATE = re.compile(r"^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$")
# Ce qui ressemble à un secret : 12 mots en minuscules de 3 à 8 lettres d'affilée (phrase de récupération), ou 32
# caractères ou plus sans espace (clé privée, jeton). Les mêmes que looksSecret de frontend/src/lib/estateSettings.js.
SEED = re.compile(r"(?:\b[a-z]{3,8}\s+){11,}[a-z]{3,8}\b")
TOKEN = re.compile(r"[A-Za-z0-9+/=_-]{32,}")


def looks_secret(text):
    return bool(SEED.search(text) or TOKEN.search(text))
YEAR = ("int", 1900, 2100)

ESTATE_SCHEMA = {
    # Ta famille : célibataire, marié ou pacsé ; part du patrimoine qui t'appartient (%)
    "status": ("choice", ("single", "married", "pacs")),
    "share": ("number", 0, 100),
    "spouseBirthYear": YEAR,
    # Option de ton conjoint : 1/4 en pleine propriété, tout en usufruit, quotité disponible, 1/4 + 3/4 en usufruit
    "spouseOption": ("choice", ("quarter", "usufruct", "available", "mixed")),
    "lastSurvivor": ("bool",),  # donation au dernier vivant
    "will": ("bool",),  # testament en faveur de ton partenaire de PACS
    "children": ("list", 10, ("object", {"birthYear": YEAR, "common": ("bool",), "disabled": ("bool",)})),
    "grandchildren": ("list", 30, ("object", {"birthYear": YEAR})),
    # Donations déjà faites : date, bénéficiaire (« child-0 », « grandchild-1 »…), montant en euros, dispositif
    "gifts": (
        "list",
        100,
        (
            "object",
            {
                "date": ("date",),
                "to": ("text", 20),
                "amount": ("number", 0, 1e10),
                "kind": ("choice", ("allowance", "familyCash", "housing")),
            },
        ),
    ),
    # Âge jusqu'où suivre le calendrier de donations et comparer (vide : 90)
    "horizonAge": ("int", 50, 110),
    # Démarches (testament, clause bénéficiaire, mandat de protection future, accès aux cryptos) : faite, dernière revue
    "checks": ("map", 10, 20, ("object", {"done": ("bool",), "reviewed": ("date",)})),
    # Calculer avec les règles en discussion (Risques)
    "proposed": ("bool",),
    # Dossier de transmission : interlocuteurs, où sont les documents, où sont les instructions d'accès aux cryptos
    "contacts": (
        "list",
        20,
        (
            "object",
            {
                "role": ("choice", ("notary", "bank", "insurer", "advisor", "accountant", "other")),
                "name": ("note", 100),
                "contact": ("note", 200),
            },
        ),
    ),
    "documents": ("note", 2000),
    "cryptoWhere": ("note", 500),
    # Pays de résidence fiscale : toi (« me »), ton conjoint (« spouse »), chaque enfant (« child-0 »…) ; vide : France
    "countries": ("map", 12, 20, ("choice", ("FR", "TH"))),
    # Montages (« sci », « holding ») : montant placé et coût annuel, en euros
    "structures": ("map", 5, 20, ("object", {"amount": ("number", 0, 1e11), "cost": ("number", 0, 1e8)})),
    # Durabilité : tes dépenses par an (en euros ; vide : celles de FIRE), gouvernance familiale (points faits)
    "lifestyle": ("number", 0, 1e8),
    "governance": ("map", 10, 20, ("bool",)),
    # Régime choisi pour une ligne de portfolio (clé « enveloppe|nom ») quand il diffère de celui par défaut
    "assetRegimes": ("map", 300, 200, ("choice", ("estate", "residence", "lifeInsurance", "dutreil", "notMine"))),
    # Chaque contrat d'assurance vie (clé : son enveloppe) : primes versées après 70 ans et leur valeur
    # d'aujourd'hui, gains compris (en euros), bénéficiaires
    "insurance": (
        "map",
        50,
        200,
        ("object", {"after70": ("number", 0, 1e10), "after70Value": ("number", 0, 1e10), "beneficiaries": ("choice", ("children", "spouse", "half"))}),
    ),
}


class Invalid(Exception):
    """Valeur qui ne suit pas le schéma."""


def _check(spec, value):
    kind = spec[0]
    if kind == "bool":
        if not isinstance(value, bool):
            raise Invalid
        return value
    if kind in ("number", "int"):
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not spec[1] <= value <= spec[2]:
            raise Invalid
        if kind == "int" and not isinstance(value, int):
            raise Invalid
        return value
    if kind == "choice":
        if not isinstance(value, str) or value not in spec[1]:
            raise Invalid
        return value
    if kind == "text":
        if not isinstance(value, str) or len(value) > spec[1]:
            raise Invalid
        return value
    if kind == "note":
        if not isinstance(value, str) or len(value) > spec[1] or looks_secret(value):
            raise Invalid
        return value
    if kind == "date":
        if not isinstance(value, str) or not DATE.match(value):
            raise Invalid
        return value
    if kind == "list":
        if not isinstance(value, list) or len(value) > spec[1]:
            raise Invalid
        return [_check(spec[2], item) for item in value]
    if kind == "object":
        if not isinstance(value, dict) or not value.keys() <= spec[1].keys():
            raise Invalid
        return {key: _check(spec[1][key], item) for key, item in value.items() if item is not None}
    if kind == "map":
        if not isinstance(value, dict) or len(value) > spec[1]:
            raise Invalid
        if not all(isinstance(key, str) and 0 < len(key) <= spec[2] for key in value):
            raise Invalid
        return {key: _check(spec[3], item) for key, item in value.items() if item is not None}
    raise Invalid


def clean_estate(value):
    """Réglages reçus -> mêmes réglages (valeurs null retirées) ; {} les efface ; None s'ils ne suivent pas le schéma."""
    try:
        return _check(("object", ESTATE_SCHEMA), value)
    except Invalid:
        return None
