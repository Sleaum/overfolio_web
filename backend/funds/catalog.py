"""
Indices dont Overfolio connaît la composition, et comment reconnaître un ETF qui les suit dans ta feuille.

Chaque indice est lu dans le fichier des positions d'un ETF iShares américain qui le réplique (funds/ishares.py) :
`product` est son numéro sur ishares.com (https://www.ishares.com/us/products/<product>/). Pour en ajouter un : trouver
l'ETF iShares, recopier son numéro, et donner les noms et les tickers sous lesquels on le trouve en Europe.

Reconnaissance (lib/strategy.js, côté site) : une ligne de portfolio suit l'indice si
- sa colonne Index (facultative) vaut la clé, le nom de l'indice ou l'un de ses noms ;
- ou son Instrument, son Name ou son Ticker contient l'un des `names` (mots qui se suivent, sans accents ni ponctuation,
  « S&P » écrit « sp »), sans aucun des mots de `exclude` (MSCI World Small Cap n'est pas le MSCI World) ;
- ou l'un des mots de son Ticker (« EPA:CW8 » -> epa, cw8) ou son Instrument entier est l'un des `tickers`.
"""

# Mots qui désignent une variante dont la composition diffère de l'indice principal
VARIANTS = ["small", "mid", "value", "growth", "momentum", "quality", "minimum", "min", "dividend", "equal", "factor"]

FUNDS = {
    "msci-world": {
        "index": "MSCI World",
        "product": 239696,  # iShares MSCI World ETF (URTH)
        "names": ["msci world", "core msci world", "msci monde"],
        "tickers": ["cw8", "ewld", "wpea", "mwrd", "iwda", "swda", "urth", "lcwd", "xdwd", "eunl", "sws"],
        "exclude": VARIANTS,
    },
    "sp500": {
        "index": "S&P 500",
        "product": 239726,  # iShares Core S&P 500 ETF (IVV)
        "names": ["sp 500", "sp500", "standard poors 500"],
        "tickers": ["pe500", "psp5", "500", "cspx", "sxr8", "vusa", "vuaa", "ese", "spy", "voo", "ivv"],
        "exclude": VARIANTS,
    },
    "acwi": {
        "index": "MSCI ACWI",
        "product": 239600,  # iShares MSCI ACWI ETF (ACWI)
        "names": ["msci acwi", "acwi", "all country world", "ftse all world", "all world"],
        "tickers": ["ssac", "iusq", "vwce", "vwrl", "vwra", "acwi"],
        "exclude": VARIANTS,
    },
    "msci-em": {
        "index": "MSCI Emerging Markets",
        "product": 239637,  # iShares MSCI Emerging Markets ETF (EEM)
        "names": ["msci emerging markets", "msci emerging", "msci em", "emerging markets", "marches emergents", "emergents"],
        "tickers": ["paeem", "aeem", "eimi", "emim", "iema", "eem", "iemg", "vfem"],
        "exclude": VARIANTS,
    },
    "msci-europe": {
        "index": "MSCI Europe",
        "product": 264617,  # iShares Core MSCI Europe ETF (IEUR, indice MSCI Europe IMI)
        "names": ["msci europe", "stoxx europe 600", "stoxx 600", "core msci europe"],
        "tickers": ["pceu", "meud", "imeu", "exsa", "ieur", "cs51"],
        "exclude": VARIANTS,
    },
    "cac40": {
        "index": "CAC 40",
        "product": 239648,  # iShares MSCI France ETF (EWQ) : le CAC 40 et MSCI France ont presque les mêmes sociétés
        "names": ["cac 40", "cac40", "msci france"],
        "tickers": ["c40", "cac", "ewq"],
        "exclude": VARIANTS,
    },
}
