// Composition des ETF indiciels (GET /api/funds/, backend funds/) : reconnaître la ligne d'un ETF qui suit un indice
// connu (MSCI World, S&P 500…) et la ventiler par pays et par secteur sur la page Strategy (lib/strategy.js).
// Fonctions pures : testables sans navigateur.
//
// Une ligne suit un indice si (même règles que backend/funds/catalog.py) :
// - sa colonne Index vaut la clé de l'indice, son nom ou l'un de ses noms ;
// - ou son Instrument ou son Name contient l'un des noms de l'indice (mots qui se suivent, sans accents ni
//   ponctuation, « S&P » écrit « sp »), sans aucun mot de `exclude` (« msci world small cap » n'est pas le MSCI World) ;
// - ou l'un des mots de son Ticker (« EPA:CW8 » : epa, cw8), ou son Instrument entier, est l'un des tickers de l'indice.
// Le nom le plus long gagne (« msci world » plutôt que « world »).

import { countryCode } from './countries.js'
import { capitalize, countryName } from './format.js'
import { t } from '../i18n/index.js'

/** Mots d'un texte, sans accents, en minuscules ; « S&P 500 » -> ['sp', '500']. */
export function words(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

/** Vrai si `run` (des mots) se trouve tel quel, d'un seul tenant, dans `list`. */
function containsRun(list, run) {
  for (let i = 0; i + run.length <= list.length; i += 1) {
    if (run.every((word, j) => list[i + j] === word)) return true
  }
  return false
}

/**
 * Prépare la reconnaissance : renvoie match({ index, texts, tickers }) -> l'indice suivi, ou null.
 * `funds` : liste de GET /api/funds/ ({ key, index, names, tickers, exclude, exposures… }).
 */
export function fundMatcher(funds) {
  const prepared = (funds ?? []).map((fund) => ({
    fund,
    names: (fund.names ?? []).map(words).filter((run) => run.length),
    tickers: new Set((fund.tickers ?? []).map((ticker) => words(ticker).join(''))),
    exclude: new Set(fund.exclude ?? []),
    labels: new Set([fund.key, fund.index, ...(fund.names ?? [])].map((text) => words(text).join(' '))),
  }))

  return function match({ index = '', texts = [], tickers = [] }) {
    if (index) {
      const wanted = words(index).join(' ')
      return prepared.find((item) => item.labels.has(wanted))?.fund ?? null
    }
    let best = null
    let bestLength = 0
    for (const item of prepared) {
      for (const text of texts) {
        const list = words(text)
        if (!list.length || list.some((word) => item.exclude.has(word))) continue
        for (const run of item.names) {
          if (run.length > bestLength && containsRun(list, run)) {
            best = item.fund
            bestLength = run.length
          }
        }
      }
    }
    if (best) return best
    // Sinon un ticker : l'Instrument entier (« CW8 »), ou l'un des mots du Ticker (« EPA:CW8 »)
    for (const item of prepared) {
      if (texts.some((text) => item.tickers.has(words(text).join('')) && words(text).length === 1)) return item.fund
      if (tickers.some((ticker) => words(ticker).some((word) => item.tickers.has(word)))) return item.fund
    }
    return null
  }
}

/** Composition chargée pour cette dimension ('area' | 'sector') : [[nom, part]], ou null. */
export function exposuresOf(fund, dimension) {
  const list = fund?.exposures?.[dimension]
  return list?.length ? list : null
}

// Secteurs GICS -> clé de traduction (strategy.gics.*) : tels qu'iShares les écrit, et leurs noms courants en français,
// pour que les secteurs de ta feuille et ceux des ETF se regroupent (sans accents ni ponctuation, en minuscules)
const GICS = {
  it: ['information technology', 'technology', 'tech', 'technologie', 'technologies', 'technologies de l information'],
  financials: ['financials', 'financial', 'finance', 'financier', 'financiere', 'services financiers'],
  healthCare: ['health care', 'healthcare', 'sante'],
  industrials: ['industrials', 'industrial', 'industrie', 'industriel', 'industriels'],
  consumerDiscretionary: ['consumer discretionary', 'consommation discretionnaire', 'biens de consommation cyclique'],
  communication: ['communication', 'communication services', 'services de communication', 'telecommunications', 'telecoms'],
  consumerStaples: ['consumer staples', 'consommation de base', 'biens de consommation de base'],
  energy: ['energy', 'energie'],
  materials: ['materials', 'materiaux', 'materiels'],
  utilities: ['utilities', 'services aux collectivites', 'services publics'],
  realEstate: ['real estate', 'immobilier'],
}
const GICS_KEYS = new Map(Object.entries(GICS).flatMap(([key, names]) => names.map((name) => [name, key])))

/**
 * Nom d'un secteur dans la langue active quand c'est un secteur GICS (« Information Technology », « Technologie »…) :
 * ceux de la feuille et ceux des ETF se regroupent. Un autre nom reste tel quel (majuscule initiale).
 */
export function sectorLabel(name) {
  if (!name) return ''
  const key = GICS_KEYS.get(words(name).join(' '))
  return key ? t(`strategy.gics.${key}`) : capitalize(name)
}

/** Pays reconnu (« usa », « United States ») -> son nom dans la langue active ; sinon le texte (majuscule initiale). */
export function areaLabel(name) {
  if (!name) return ''
  const code = countryCode(name)
  return code ? countryName(code) : capitalize(name)
}
