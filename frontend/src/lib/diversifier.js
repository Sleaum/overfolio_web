// Frontière avec un actif diversifiant (bas de la page Charts > Volatility, components/models/DiversifierFrontier.vue) : les actifs
// de ton portefeuille (ta répartition d'aujourd'hui, brute ou nette, ta cible ou un portefeuille modèle :
// composables/useTestedPortfolio.js), chacun séparément, et un actif ajouté choisi par onglet (or, immobilier,
// monétaire, managed futures, bitcoin ou réglages libres). Fonctions pures : testables sans navigateur.
//
// - Actifs du portefeuille : ses classes d'actifs exprimées en séries historiques de Damodaran (testable() de
//   lib/backtest.js) ; chaque série détenue est un actif, avec sa moyenne, sa volatilité et ses corrélations sur la
//   période choisie (lib/parametric.js). La part sans historique (cryptos…) est mise de côté, comme dans les autres méthodes.
// - Actif ajouté : rendement attendu, volatilité et corrélation avec chacun des actifs du portefeuille. Préremplis par
//   l'historique quand la série existe (or, immobilier, monétaire), sinon par des hypothèses de départ écrites ici
//   (managed futures, bitcoin, sur mesure : corrélation `corrStocks` avec les actions, `corrBonds` avec les
//   obligations et le monétaire, nulle avec le reste). Si l'actif ajouté est déjà dans le portefeuille (de l'or dans
//   un portefeuille qui en a), c'est le même actif : ses réglages s'appliquent aussi à la part déjà détenue.
// - Période « 10 dernières années » : en plus des séries de Damodaran, le bitcoin (lib/bitcoinData.js) a un historique
//   assez long. L'onglet Bitcoin prend alors ses paramètres de l'historique, et la part en cryptos de ta répartition
//   d'aujourd'hui (onglet portfolio, Asset « crypto ») devient un actif du calcul au lieu d'être mise de côté.
// - Nuage : 1 500 répartitions tirées au hasard (graine fixe, mêmes points à chaque calcul) entre tous ces actifs,
//   sans vente à découvert, colorées par ratio de Sharpe ((rendement - taux sans risque) / volatilité). Frontière
//   efficiente exacte (lib/parametric.js) avec l'actif ajouté, et sans lui (tes actifs seuls, réorganisés).
// - Portefeuille tangent : le point de la frontière au meilleur ratio de Sharpe. Droite de levier : prêter au taux sans
//   risque (levier < 1) ou emprunter au taux sans risque + spread (levier > 1) ; repères à même volatilité et à même
//   rendement que ton portefeuille.

import { PRESETS } from './backtest.js'
import { LAST_YEAR, RETURNS, YEARS } from './backtestData.js'
import { BITCOIN_FIRST_YEAR, BITCOIN_LAST_YEAR, BITCOIN_RETURNS } from './bitcoinData.js'
import { PARAM_SERIES, frontier, portfolioStats } from './parametric.js'

/** Périodes proposées : celles de Parametric, plus les 10 dernières années (avec le bitcoin). */
export const DIVERSIFIER_PERIODS = { ...PRESETS, last10: [LAST_YEAR - 9, LAST_YEAR] }

/** Le bitcoin a-t-il un rendement pour chaque année de la période ? */
export const bitcoinCovers = (from, to) => from >= BITCOIN_FIRST_YEAR && to <= BITCOIN_LAST_YEAR

/**
 * Moyennes, volatilités, corrélations et covariances annuelles de `from` à `to` inclus : les six séries de Damodaran
 * (lib/parametric.js), plus le bitcoin quand la période est couverte (en rendements logarithmiques). `series` : noms
 * dans l'ordre des tableaux.
 */
export function periodStats(from, to) {
  const series = bitcoinCovers(from, to) ? [...PARAM_SERIES, 'bitcoin'] : [...PARAM_SERIES]
  const years = []
  for (let year = from; year <= to; year++) years.push(year)
  // Bitcoin en rendements logarithmiques, ln(1 + r) : ses années extrêmes (+1 328 % en 2017) donneraient sinon une
  // moyenne arithmétique de plus de 200 % par an, sans rapport avec ce qu'il a rapporté (environ 70 % par an composés)
  const bitcoin = (year) => Math.log(1 + BITCOIN_RETURNS[year])
  const data = series.map((name) => years.map((year) => (name === 'bitcoin' ? bitcoin(year) : RETURNS[name][year - YEARS[0]])))
  const n = years.length
  const mean = data.map((list) => list.reduce((sum, r) => sum + r, 0) / n)
  const cov = data.map((a, i) => data.map((b, j) => a.reduce((sum, r, k) => sum + (r - mean[i]) * (b[k] - mean[j]), 0) / (n - 1)))
  const vol = cov.map((row, i) => Math.sqrt(row[i]))
  const corr = cov.map((row, i) => row.map((c, j) => c / (vol[i] * vol[j])))
  return { series, years: n, mean, vol, corr, cov }
}

/**
 * Poids du portefeuille dans l'ordre de `stats.series`. `testable` : testable() de lib/backtest.js (poids par série de
 * la partie qui a un historique, et part mise de côté) ; `crypto` : part de tes cryptos dans la répartition (0 à 1),
 * qui va au bitcoin quand la période le couvre. Renvoie { weights, excluded } (part encore mise de côté).
 */
export function portfolioWeights(stats, testable, crypto = 0) {
  const kept = 1 - testable.excluded
  const btc = stats.series.includes('bitcoin') ? Math.min(Math.max(crypto, 0), testable.excluded) : 0
  const raw = stats.series.map((name) => (name === 'bitcoin' ? btc : (testable.weights[name] ?? 0) * kept))
  const sum = raw.reduce((a, b) => a + b, 0) || 1
  return { weights: raw.map((w) => w / sum), excluded: testable.excluded - btc }
}

const indexIn = (stats, series) => stats.series.indexOf(series)
// Séries liées aux actions et aux obligations, pour les hypothèses de corrélation
const EQUITY_LIKE = ['stocks', 'smallCaps']
const BOND_LIKE = ['bonds', 'bills']
const MIN_WEIGHT = 0.0005 // en dessous, une série n'est pas considérée comme détenue
const BILLS = 'bills'

/**
 * Onglets de l'actif ajouté. `series` : série historique de lib/backtestData.js (paramètres tirés de la période) ;
 * `assumed` : hypothèses de départ quand le site n'a pas d'historique long (rendement, volatilité, corrélations
 * avec les actions et avec les obligations).
 */
export const DIVERSIFIERS = [
  { key: 'gold', series: 'gold' },
  { key: 'realEstate', series: 'realEstate' },
  { key: 'bills', series: 'bills' },
  // Tendance (CTA) : rendement et volatilité de long terme des indices de managed futures, peu liés aux actions
  { key: 'managedFutures', assumed: { mean: 0.05, vol: 0.15, corrStocks: 0, corrBonds: 0.2 } },
  // Historique sur les 10 dernières années seulement (lib/bitcoinData.js) ; sur une période plus longue, hypothèse
  // prudente, à régler
  { key: 'bitcoin', series: 'bitcoin', assumed: { mean: 0.15, vol: 0.65, corrStocks: 0.3, corrBonds: 0.1 } },
  // Réglages libres : un actif peu rentable mais non corrélé
  { key: 'custom', assumed: { mean: 0.04, vol: 0.1, corrStocks: 0, corrBonds: 0 } },
]
const itemOf = (key) => DIVERSIFIERS.find((d) => d.key === key) ?? DIVERSIFIERS[0]

/** Série historique de l'actif ajouté sur cette période, ou null (hypothèse de départ). */
const ownSeries = (key, stats) => {
  const series = itemOf(key).series
  return series && stats.series.includes(series) ? series : null
}

/** Séries détenues par le portefeuille (poids dans l'ordre de stats.series), hors celle de l'actif ajouté. */
export function heldSeries(stats, weights, key) {
  const own = ownSeries(key, stats)
  return stats.series.filter((series, i) => weights[i] > MIN_WEIGHT && series !== own)
}

/**
 * Paramètres de départ de l'actif ajouté : { mean, vol, corr: { série: corrélation }, historical } pour chaque série
 * détenue (heldSeries).
 */
export function diversifierDefaults(key, stats, weights) {
  const item = itemOf(key)
  const own = ownSeries(key, stats)
  const corr = {}
  for (const series of heldSeries(stats, weights, key)) {
    if (own) corr[series] = stats.corr[indexIn(stats, series)][indexIn(stats, own)]
    else corr[series] = EQUITY_LIKE.includes(series) ? item.assumed.corrStocks : BOND_LIKE.includes(series) ? item.assumed.corrBonds : 0
  }
  if (!own) return { mean: item.assumed.mean, vol: item.assumed.vol, corr, historical: false }
  const d = indexIn(stats, own)
  return { mean: stats.mean[d], vol: stats.vol[d], corr, historical: true }
}

/** Taux sans risque de départ : rendement moyen des bons du Trésor à 3 mois sur la période. */
export const defaultRiskFree = (stats) => stats.mean[indexIn(stats, BILLS)]

/**
 * Actifs du calcul : les séries détenues puis l'actif ajouté. { series, mean, vol, corr, cov, base } ; `base` : poids
 * de ton portefeuille sur ces actifs (la part d'une série identique à l'actif ajouté va à l'actif ajouté).
 */
export function buildAssets(stats, weights, key, params) {
  const own = ownSeries(key, stats)
  const held = heldSeries(stats, weights, key)
  const idx = held.map((series) => indexIn(stats, series))
  const n = held.length + 1
  const mean = [...idx.map((i) => stats.mean[i]), params.mean]
  const vol = [...idx.map((i) => stats.vol[i]), params.vol]
  const corr = Array.from({ length: n }, (_, a) =>
    Array.from({ length: n }, (_, b) => {
      if (a === b) return 1
      if (a < n - 1 && b < n - 1) return stats.corr[idx[a]][idx[b]]
      const series = held[a < n - 1 ? a : b]
      return params.corr[series] ?? 0
    }),
  )
  const cov = corr.map((row, a) => row.map((c, b) => c * vol[a] * vol[b]))
  const ownWeight = own ? weights[indexIn(stats, own)] ?? 0 : 0
  const base = [...idx.map((i) => weights[i]), ownWeight]
  const sum = base.reduce((s, w) => s + w, 0) || 1
  return { series: held, mean, vol, corr, cov, base: base.map((w) => w / sum) }
}

/** Les corrélations réglées peuvent-elles exister ensemble ? (matrice semi-définie positive : Cholesky aboutit) */
export function correlationsConsistent(corr) {
  const n = corr.length
  const L = Array.from({ length: n }, () => new Array(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = corr[i][j]
      for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k]
      if (i === j) {
        if (sum < -1e-9) return false
        L[i][i] = Math.sqrt(Math.max(sum, 0))
      } else L[i][j] = L[j][j] > 1e-12 ? sum / L[j][j] : 0
    }
  }
  return true
}

const sharpe = (p, riskFree) => (p.vol > 0 ? (p.mean - riskFree) / p.vol : 0)

/** Portefeuille au meilleur ratio de Sharpe d'une frontière, ou null si aucun ne rapporte plus que le taux sans risque. */
function bestSharpe(curve, riskFree) {
  const best = curve.reduce((top, p) => (sharpe(p, riskFree) > sharpe(top, riskFree) ? p : top), curve[0])
  return best.mean > riskFree ? { ...best, sharpe: sharpe(best, riskFree) } : null
}

/** Répartitions tirées au hasard, toujours les mêmes (graine fixe) : poids positifs de somme 1. */
function randomWeights(n, count) {
  let seed = 20261205
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return (seed + 0.5) / 4294967296
  }
  const out = []
  for (let k = 0; k < count; k++) {
    // Loi de Dirichlet : -log(u) normalisés ; la puissance étale les points vers les bords
    const g = Array.from({ length: n }, () => (-Math.log(random())) ** 1.6)
    const sum = g.reduce((s, x) => s + x, 0)
    out.push(g.map((x) => x / sum))
  }
  return out
}

/** Rendement attendu d'un levier `L` sur le portefeuille tangent : prêt sous 1, emprunt au-dessus. */
export function leveredMean(tangent, L, riskFree, spread) {
  return L <= 1 ? riskFree + L * (tangent.mean - riskFree) : L * tangent.mean - (L - 1) * (riskFree + spread)
}

/** Levier qui donne le rendement `target` (prêt ou emprunt), ou null si le portefeuille tangent ne le permet pas. */
function leverageFor(tangent, target, riskFree, spread) {
  if (!(tangent.mean > riskFree)) return null
  const lend = (target - riskFree) / (tangent.mean - riskFree)
  if (lend <= 1) return lend > 0 ? lend : null
  const cost = riskFree + spread
  return tangent.mean > cost ? (target - cost) / (tangent.mean - cost) : null
}

/** Rendement de la frontière à une volatilité donnée (interpolation linéaire), ou null hors de la courbe. */
function frontierAt(curve, vol) {
  for (let k = 1; k < curve.length; k++) {
    const a = curve[k - 1]
    const b = curve[k]
    if (vol >= a.vol && vol <= b.vol) return b.vol === a.vol ? b.mean : a.mean + ((b.mean - a.mean) * (vol - a.vol)) / (b.vol - a.vol)
  }
  return null
}

/**
 * Tout ce que dessine le graphique. options : { stats, weights, key, params, riskFree, spread, leverage } ;
 * `stats` : periodStats() ; `weights` : poids du portefeuille par série (ordre de stats.series, portfolioWeights()) ; `key` : onglet de l'actif ajouté ;
 * `params` : diversifierDefaults(), éventuellement réglés. Poids des résultats dans l'ordre de `assets.series`, puis
 * l'actif ajouté.
 */
export function diversifierModel({ stats, weights, key, params, riskFree, spread, leverage }) {
  const assets = buildAssets(stats, weights, key, params)
  const n = assets.mean.length
  const withSharpe = (p) => ({ ...p, sharpe: sharpe(p, riskFree) })
  const point = (w) => withSharpe({ ...portfolioStats(w, assets), w })

  const cloud = randomWeights(n, n > 1 ? 1500 : 1).map(point)
  const curve = frontier(assets, 80)
  const tangent = bestSharpe(frontier(assets, 200), riskFree)
  const base = point(assets.base)

  // Sans l'actif ajouté : tes actifs seuls, réorganisés (poids 0 pour l'actif ajouté)
  const m = n - 1
  let without = { curve: [], tangent: null }
  if (m > 0) {
    const sub = { mean: assets.mean.slice(0, m), cov: assets.cov.slice(0, m).map((row) => row.slice(0, m)) }
    const pad = (p) => ({ ...p, w: [...p.w, 0] })
    const best = bestSharpe(frontier(sub, 200), riskFree)
    without = { curve: frontier(sub, 60).map(pad), tangent: best && pad(best) }
  }
  // Ton portefeuille tel quel est lui-même une façon d'organiser tes actifs : quand l'actif ajouté en fait déjà partie
  // (de l'or dans un portefeuille qui en a), les autres actifs seuls peuvent faire moins bien que lui
  if (base.mean > riskFree && (!without.tangent || base.sharpe > without.tangent.sharpe)) without.tangent = base

  const result = {
    assets,
    consistent: correlationsConsistent(assets.corr),
    cloud,
    curve,
    tangent,
    base,
    without,
    line: [],
    below: [],
    sameVol: null,
    sameReturn: null,
  }
  if (!tangent || !leverage) return result

  // Droite de levier, du taux sans risque jusqu'à un peu au-delà du risque le plus grand affiché
  const maxVol = Math.max(...assets.vol, tangent.vol, base.vol) * 1.15
  const steps = 120
  const maxL = maxVol / tangent.vol
  for (let k = 0; k <= steps; k++) {
    const L = (maxL * k) / steps
    const p = { L, vol: L * tangent.vol, mean: leveredMean(tangent, L, riskFree, spread) }
    const onCurve = L > 1 ? frontierAt(curve, p.vol) : null
    p.under = onCurve !== null && p.mean < onCurve - 1e-6
    result.line.push(p)
  }
  // Morceaux sous la frontière (en rouge) : suites de points consécutifs
  let run = []
  for (const p of result.line) {
    if (p.under) run.push(p)
    else if (run.length) {
      result.below.push(run)
      run = []
    }
  }
  if (run.length) result.below.push(run)

  // Même volatilité que ton portefeuille, puis même rendement (levier de prêt ou d'emprunt)
  if (base.vol > 0) {
    const L = base.vol / tangent.vol
    result.sameVol = { L, vol: base.vol, mean: leveredMean(tangent, L, riskFree, spread) }
  }
  const L = leverageFor(tangent, base.mean, riskFree, spread)
  if (L !== null) result.sameReturn = { L, vol: L * tangent.vol, mean: base.mean }
  return result
}
