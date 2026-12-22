// Page Backtesting de la rubrique Plan (/plan/risk/backtesting) : rejoue une répartition sur les rendements
// historiques de lib/backtestData.js. Fonctions pures : testables sans navigateur.
//
// Méthode :
// - la répartition testée est exprimée dans les classes des modèles (lib/models.js : actions, obligations longues, or…) ;
//   chaque classe prend la série historique la plus proche (CLASS_SERIES), une approximation quand il n'y en a pas
//   de dédiée (actions internationales -> S&P 500, matières premières -> or, private equity -> petites cap.…) ;
// - ce qui n'a pas d'historique assez long (crypto, objets, catégorie « autres » de Plan > Allocation) est écarté, et le
//   reste ramené à 100 % ;
// - rééquilibrage chaque année : au 1er janvier, le portefeuille revient à sa répartition ; son rendement de l'année
//   est donc la moyenne des rendements des séries, pondérée par la répartition ;
// - valeurs de fin d'année pour 100 investis au départ ; pas de versements, pas de frais, pas d'impôts.

import { LAST_YEAR, RETURNS, YEARS } from './backtestData.js'
import { CLASSES, MODELS } from './models.js'
import { OTHER, classOfRow, currentAmounts, targetSum } from './target.js'

/** Série historique de chaque classe des modèles ; `proxy` : pas de série dédiée, la plus proche est utilisée. */
export const CLASS_SERIES = {
  equity: { series: 'stocks' },
  equityValue: { series: 'stocks', proxy: true },
  smallValue: { series: 'smallCaps', proxy: true },
  privateEquity: { series: 'smallCaps', proxy: true },
  equityIntl: { series: 'stocks', proxy: true },
  emerging: { series: 'stocks', proxy: true },
  bondsLong: { series: 'bonds', proxy: true },
  bondsMid: { series: 'bonds' },
  bondsIndexed: { series: 'bonds', proxy: true },
  cash: { series: 'bills' },
  gold: { series: 'gold' },
  commodities: { series: 'gold', proxy: true },
  realEstate: { series: 'realEstate', proxy: true },
  trend: { series: 'bills', proxy: true },
  longVol: { series: 'bills', proxy: true },
}

/** Classes sans historique assez long : écartées du test (crypto ; « autres » de Plan > Allocation aussi). */
export const NO_HISTORY = ['crypto']

/** Portefeuilles de comparaison, en séries : 100 % actions et 60 % actions / 40 % obligations. */
export const BENCHMARKS = {
  stocks: { stocks: 1 },
  sixtyForty: { stocks: 0.6, bonds: 0.4 },
}

/** Périodes toutes faites : [première année, dernière année]. */
export const PRESETS = {
  all: [YEARS[0], LAST_YEAR],
  since1970: [1970, LAST_YEAR],
  since2000: [2000, LAST_YEAR],
  last20: [LAST_YEAR - 19, LAST_YEAR],
}

/* ---------- Portefeuilles à tester (en classes, pourcentages) ---------- */

/** Répartition d'un portefeuille modèle : { classe: % } (une classe présente deux fois est additionnée). */
export function modelClasses(model) {
  const classes = {}
  for (const [cls, value] of model.allocation) classes[cls] = (classes[cls] ?? 0) + value
  return classes
}

/**
 * Ta cible de Plan > Allocation : { classe: % }, ou null si elle n'est pas réglée (somme différente de 100).
 * Une cible réglée en types d'actifs (public equity, fiat…) est rangée en classes comme ta feuille (classOfRow).
 */
export function targetClasses(target) {
  if (!target) return null
  const shares = target.basis === 'classes' ? target.classes : target.types
  if (Math.abs(targetSum(shares) - 100) > 0.5) return null
  const classes = {}
  for (const [key, value] of Object.entries(shares ?? {})) {
    const pct = Number(value) || 0
    if (pct <= 0) continue
    const cls = target.basis === 'classes' ? key : classOfRow(key)
    classes[cls] = (classes[cls] ?? 0) + pct
  }
  return classes
}

/**
 * Ta répartition d'aujourd'hui (table portfolio) : { classe: % }, ou null si rien n'est lisible. `mode` : 'gross'
 * (actifs bruts, par défaut) ou 'net' (dettes déduites classe par classe ; une classe négative compte pour 0).
 */
export function sheetClasses(portfolio, mode = 'gross') {
  const current = currentAmounts(portfolio, 'classes', mode)
  if (!current) return null
  return Object.fromEntries(Object.entries(current.amounts).map(([cls, amount]) => [cls, (amount / current.total) * 100]))
}

/**
 * Partie testable d'une répartition : { classes: [{ cls, share, series, proxy }], excluded, weights }.
 * `share` : part dans le portefeuille testé (fraction, somme 1) ; `excluded` : part écartée faute d'historique
 * (fraction de la répartition d'origine) ; `weights` : poids par série historique, { stocks: 0.6, … }.
 * Renvoie null s'il ne reste rien à tester.
 */
export function testable(classes) {
  const entries = Object.entries(classes ?? {}).filter(([, value]) => Number(value) > 0)
  const total = entries.reduce((sum, [, value]) => sum + Number(value), 0)
  if (!(total > 0)) return null
  const kept = entries.filter(([cls]) => cls !== OTHER && CLASS_SERIES[cls])
  const keptTotal = kept.reduce((sum, [, value]) => sum + Number(value), 0)
  if (!(keptTotal > 0)) return null

  const order = Object.keys(CLASSES)
  const rows = kept
    .map(([cls, value]) => ({ cls, share: Number(value) / keptTotal, ...CLASS_SERIES[cls] }))
    .sort((a, b) => b.share - a.share || order.indexOf(a.cls) - order.indexOf(b.cls))
  const weights = {}
  for (const row of rows) weights[row.series] = (weights[row.series] ?? 0) + row.share
  return { classes: rows, excluded: 1 - keptTotal / total, weights }
}

/** Les portefeuilles modèles proposés, dans l'ordre de la page Classic. */
export const MODEL_CHOICES = MODELS.map((model) => ({ key: model.key, name: model.name, classes: modelClasses(model) }))

/* ---------- Calcul ---------- */

/** Rendements annuels d'un portefeuille rééquilibré chaque année : [{ year, r }], de `from` à `to` inclus. */
export function portfolioReturns(weights, from, to) {
  const out = []
  for (let year = Math.max(from, YEARS[0]); year <= Math.min(to, LAST_YEAR); year++) {
    const i = year - YEARS[0]
    let r = 0
    for (const [series, weight] of Object.entries(weights)) r += weight * RETURNS[series][i]
    out.push({ year, r })
  }
  return out
}

/**
 * Valeur de 100 investis au début de la première année, puis en fin de chaque année : [{ year, value, drawdown }].
 * Le premier point (year = première année - 1) est le départ ; `drawdown` : écart au plus haut atteint (0 ou négatif).
 */
export function growth(returns, start = 100) {
  const first = returns[0]?.year ?? YEARS[0]
  const points = [{ year: first - 1, value: start, drawdown: 0 }]
  let value = start
  let peak = start
  for (const { year, r } of returns) {
    value *= 1 + r
    peak = Math.max(peak, value)
    points.push({ year, value, drawdown: value / peak - 1 })
  }
  return points
}

/**
 * Repères d'une série de rendements annuels :
 * { years, cagr, mean, volatility, best, worst, negativeYears, final, drawdown }
 * - cagr : rendement annualisé (géométrique) ; mean : moyenne arithmétique ; volatility : écart-type des rendements
 *   annuels (null sur une seule année) ; best / worst : { year, r } ;
 * - drawdown : plus forte baisse depuis un plus haut, { depth, peakYear, troughYear, recoveryYear, years } en fin
 *   d'année (peakYear = première année - 1 : le départ) ; recoveryYear : première fin d'année revenue au plus haut,
 *   null si pas encore ; years : années entre le plus haut et ce retour (null si pas encore). depth = 0 : jamais de baisse.
 */
export function stats(returns, start = 100) {
  const n = returns.length
  if (!n) return null
  const points = growth(returns, start)
  const final = points[points.length - 1].value
  const mean = returns.reduce((sum, { r }) => sum + r, 0) / n
  const variance = n > 1 ? returns.reduce((sum, { r }) => sum + (r - mean) ** 2, 0) / (n - 1) : null
  const best = returns.reduce((a, b) => (b.r > a.r ? b : a))
  const worst = returns.reduce((a, b) => (b.r < a.r ? b : a))

  // Plus forte baisse : pour chaque point, l'écart au plus haut précédent
  let peak = points[0]
  let deepest = { depth: 0, peakYear: null, troughYear: null, peakValue: start }
  for (const point of points) {
    if (point.value > peak.value) peak = point
    const depth = point.value / peak.value - 1
    if (depth < deepest.depth) deepest = { depth, peakYear: peak.year, troughYear: point.year, peakValue: peak.value }
  }
  let recoveryYear = null
  if (deepest.depth < 0) {
    const after = points.find((point) => point.year > deepest.troughYear && point.value >= deepest.peakValue)
    recoveryYear = after?.year ?? null
  }

  return {
    years: n,
    cagr: (final / start) ** (1 / n) - 1,
    mean,
    volatility: variance === null ? null : Math.sqrt(variance),
    best,
    worst,
    negativeYears: returns.filter(({ r }) => r < 0).length,
    final,
    drawdown: {
      depth: deepest.depth,
      peakYear: deepest.peakYear,
      troughYear: deepest.troughYear,
      recoveryYear,
      years: recoveryYear === null || deepest.peakYear === null ? null : recoveryYear - deepest.peakYear,
    },
  }
}

/**
 * Backtest complet d'un portefeuille (poids par série) et des deux comparaisons, de `from` à `to` :
 * { from, to, runs: [{ key, returns, points, stats }] } avec key = 'portfolio', 'stocks', 'sixtyForty'.
 */
export function runBacktest(weights, from, to) {
  const run = (key, w) => {
    const returns = portfolioReturns(w, from, to)
    return { key, returns, points: growth(returns), stats: stats(returns) }
  }
  return {
    from,
    to,
    runs: [run('portfolio', weights), ...Object.entries(BENCHMARKS).map(([key, w]) => run(key, w))],
  }
}

/** Période ramenée dans les données : { from, to } avec from <= to. */
export function clampPeriod(from, to) {
  const lo = YEARS[0]
  const f = Math.min(Math.max(Number(from) || lo, lo), LAST_YEAR)
  const t = Math.min(Math.max(Number(to) || LAST_YEAR, f), LAST_YEAR)
  return { from: f, to: t }
}
