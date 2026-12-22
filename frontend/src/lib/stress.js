// Page Stress testing de la rubrique Plan (/plan/risk) : les grandes crises rejouées sur une
// répartition, et un choc sur mesure. Fonctions pures : testables sans navigateur.
//
// Chaque crise est la baisse des actions américaines de leur plus haut à leur plus bas (S&P 500, cours de clôture,
// hors dividendes), aux dates des tables de Yardeni Research (« S&P 500 Bull & Bear Market Tables », source
// Standard & Poor's). Pendant ces mêmes dates, les autres séries (obligations, monétaire, immobilier, or) prennent
// les rendements annuels de lib/backtestData.js (Damodaran), répartis régulièrement sur l'année au prorata des jours :
// faute de cours quotidiens, leurs mouvements brusques sont lissés.
//
// Le choc d'une classe d'actifs des modèles est celui de sa série (CLASS_SERIES de lib/backtest.js). Seule exception :
// les petites capitalisations suivent ici les actions (pas de cours quotidiens pour elles, et elles baissent en
// général au moins autant). La part sans historique (crypto, « autres ») est écartée comme dans Backtesting.

import { RETURNS, YEARS } from './backtestData.js'
import { CLASS_SERIES } from './backtest.js'
import { CLASSES } from './models.js'

/** Source des dates et des cours du S&P 500. */
export const EPISODES_SOURCE = {
  name: 'Yardeni Research',
  url: 'https://archive.yardeni.com/pub/sp500corrbeartables.pdf',
}

/**
 * Les crises, de la plus ancienne à la plus récente : dates du plus haut et du plus bas du S&P 500, et ses cours
 * de clôture ces jours-là. 1929 : du plus haut du 7 septembre 1929 au plus bas du 1er juin 1932 (les deux baisses
 * de la table, sans nouveau plus haut entre elles).
 */
export const EPISODES = [
  { key: 'crash1929', from: '1929-09-07', to: '1932-06-01', peak: 31.92, trough: 4.4 },
  { key: 'oil1973', from: '1973-01-11', to: '1974-10-03', peak: 120.24, trough: 62.28 },
  { key: 'dotcom2000', from: '2000-03-24', to: '2002-10-09', peak: 1527.46, trough: 776.76 },
  { key: 'gfc2008', from: '2007-10-09', to: '2009-03-09', peak: 1565.15, trough: 676.53 },
  { key: 'covid2020', from: '2020-02-19', to: '2020-03-23', peak: 3386.15, trough: 2237.4 },
  { key: 'inflation2022', from: '2022-01-03', to: '2022-10-12', peak: 4796.56, trough: 3577.03 },
]

/** Séries utilisées par les chocs (les petites capitalisations suivent les actions). */
export const STRESS_SERIES = ['stocks', 'bonds', 'bills', 'realEstate', 'gold']

/** Série et approximation de chaque classe d'actifs pour les chocs. */
export const CLASS_STRESS = Object.fromEntries(
  Object.entries(CLASS_SERIES).map(([cls, { series, proxy }]) => [
    cls,
    series === 'smallCaps' ? { series: 'stocks', proxy: true } : { series, proxy: Boolean(proxy) },
  ]),
)

const DAY = 86_400_000
const utc = (iso) => Date.parse(`${iso}T00:00:00Z`)
const yearStart = (year) => Date.UTC(year, 0, 1)

/**
 * Rendement d'une série annuelle entre deux dates ISO (`to` exclu) : chaque année touchée compte pour la part de ses
 * jours comprise dans la période, à rythme constant ((1 + r) ^ part). Année entière : son rendement exact.
 */
export function proratedReturn(series, from, to) {
  const start = utc(from)
  const end = utc(to)
  if (!(end > start)) return 0
  let factor = 1
  for (let year = new Date(start).getUTCFullYear(); year <= new Date(end - 1).getUTCFullYear(); year++) {
    const i = year - YEARS[0]
    const r = RETURNS[series][i]
    if (r === undefined) throw new Error(`Pas de rendement ${series} pour ${year}`)
    const days = (yearStart(year + 1) - yearStart(year)) / DAY
    const inside = (Math.min(end, yearStart(year + 1)) - Math.max(start, yearStart(year))) / DAY
    factor *= (1 + r) ** (inside / days)
  }
  return factor - 1
}

/** Choc de chaque série pendant une crise : { stocks: -0.568, bonds: 0.21, … } (fractions). */
export function episodeShocks(episode) {
  const shocks = { stocks: episode.trough / episode.peak - 1 }
  for (const series of STRESS_SERIES) if (series !== 'stocks') shocks[series] = proratedReturn(series, episode.from, episode.to)
  return shocks
}

/** Les crises avec leurs chocs par série, calculés une fois. */
export const EPISODE_SHOCKS = Object.fromEntries(EPISODES.map((episode) => [episode.key, episodeShocks(episode)]))

/** Choc d'une classe d'actifs pendant une crise (fraction). */
export const classShock = (cls, episodeKey) => EPISODE_SHOCKS[episodeKey][CLASS_STRESS[cls].series]

/** Portefeuilles de comparaison, en séries : 100 % actions et 60 % actions / 40 % obligations. */
export const BENCHMARKS = {
  stocks: { stocks: 1 },
  sixtyForty: { stocks: 0.6, bonds: 0.4 },
}

/** Effet d'une crise sur un portefeuille de comparaison (fraction). */
export function benchmarkShock(benchmark, episodeKey) {
  const shocks = EPISODE_SHOCKS[episodeKey]
  return Object.entries(BENCHMARKS[benchmark]).reduce((sum, [series, weight]) => sum + weight * shocks[series], 0)
}

/**
 * Effet d'un choc sur la partie testable d'une répartition (`testable()` de lib/backtest.js).
 * `shockOf(cls)` : choc de chaque classe (fraction). `amount` : montant testé (devise d'affichage), ou null.
 * Renvoie { total, amount, rows: [{ cls, share, shock, effect, amount, series, proxy }] } : `effect` est la part de la
 * perte due à la classe (share × shock), `total` leur somme, les montants valent `amount` × ces fractions.
 */
export function applyShock(tested, shockOf, amount = null) {
  const rows = tested.classes.map((row) => {
    const shock = shockOf(row.cls)
    const effect = row.share * shock
    return {
      cls: row.cls,
      share: row.share,
      shock,
      effect,
      amount: amount === null ? null : amount * effect,
      series: CLASS_STRESS[row.cls].series,
      proxy: CLASS_STRESS[row.cls].proxy,
    }
  })
  const total = rows.reduce((sum, row) => sum + row.effect, 0)
  return { total, amount: amount === null ? null : amount * total, rows }
}

/** Effet de chaque crise sur la répartition : [{ key, ...applyShock() }], dans l'ordre de EPISODES. */
export function runEpisodes(tested, amount = null) {
  return EPISODES.map((episode) => ({ key: episode.key, ...applyShock(tested, (cls) => classShock(cls, episode.key), amount) }))
}

/* ---------- Choc sur mesure ---------- */

export const CUSTOM_MIN = -100
export const CUSTOM_MAX = 300

/** Choc sur mesure de départ : celui d'une crise, en % entiers, pour chaque classe d'actifs. */
export function customFrom(episodeKey) {
  // Classes avec une série : la crypto n'a pas d'historique, elle est écartée des chocs
  return Object.fromEntries(Object.keys(CLASSES).filter((cls) => CLASS_STRESS[cls]).map((cls) => [cls, Math.round(classShock(cls, episodeKey) * 100)]))
}

/** Choc réglé pour une classe, en % borné ; `fallback` si la valeur est absente ou illisible. */
export function customValue(custom, cls, fallback) {
  const n = Number(custom?.[cls])
  if (custom?.[cls] === '' || custom?.[cls] === null || custom?.[cls] === undefined || !Number.isFinite(n)) return fallback
  return Math.min(CUSTOM_MAX, Math.max(CUSTOM_MIN, n))
}
