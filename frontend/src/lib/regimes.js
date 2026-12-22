// Page Regimes de la rubrique Simulation (/simulation/regimes) : un marché qui alterne entre deux états, expansion et
// crise, avec des probabilités de passer de l'un à l'autre (chaîne de Markov). Fonctions pures.
//
// - Estimation (modèle de Hamilton, algorithme de Baum-Welch) sur les rendements annuels des actions américaines
//   (S&P 500, 1928-2025, lib/backtestData.js) : chaque régime a sa moyenne et sa volatilité, et chaque année une
//   probabilité d'appartenir à chacun. La crise est le régime de plus faible moyenne.
//   Avec 98 années, l'algorithme peut aboutir à plusieurs découpages selon son point de départ : années fastes contre
//   années ordinaires, ou années 1930 contre tout le reste (un régime dont on ne sort jamais). Il part donc d'un régime
//   de crise (moyenne -20 %, volatilité 15 %) et d'une expansion (15 %, 12 %) : il aboutit à la séparation entre
//   expansion et crise, de vraisemblance presque égale à la meilleure (tests/regimes.test.js).
// - Dans chaque régime, les six séries ont leurs moyennes et covariances, pondérées par ces probabilités : la
//   répartition testée y a donc un rendement attendu et une volatilité propres.
// - Simulation : chaque trajectoire part du régime de 2025 (probabilité estimée), change de régime chaque année
//   selon la matrice de transition, et tire le rendement de l'année d'une loi normale du régime en cours. Projection
//   mois par mois jusqu'à l'objectif : lib/projection.js.

import { RETURNS, YEARS } from './backtestData.js'
import { projectRuns } from './projection.js'
import { randomGenerator } from './simulation.js'

export const RUNS = 5000
const SERIES = ['stocks', 'smallCaps', 'bonds', 'bills', 'realEstate', 'gold']
const density = (x, mean, vol) => Math.exp(-(((x - mean) / vol) ** 2) / 2) / (vol * Math.sqrt(2 * Math.PI))

/**
 * Modèle à deux régimes estimé sur une série de rendements (`start` : moyennes et volatilités de départ) : { mean: [m0, m1], vol: [s0, s1], P (transitions),
 * gamma (probabilité de chaque régime, année par année), loglik }. Régime 0 : expansion ; régime 1 : crise.
 */
export function fitRegimes(x, { iterations = 2000, start = { mean: [0.15, -0.2], vol: [0.12, 0.15] } } = {}) {
  const T = x.length
  let mean = [...start.mean]
  let vol = [...start.vol]
  let P = [
    [0.85, 0.15],
    [0.5, 0.5],
  ]
  let pi = [0.5, 0.5]
  let gamma = []
  let loglik = -Infinity

  for (let it = 0; it < iterations; it++) {
    // Avant (filtre de Hamilton, normalisé) et arrière
    const alpha = []
    const scale = []
    for (let t = 0; t < T; t++) {
      const prior = t === 0 ? pi : [0, 1].map((j) => alpha[t - 1][0] * P[0][j] + alpha[t - 1][1] * P[1][j])
      const a = [0, 1].map((j) => prior[j] * density(x[t], mean[j], vol[j]))
      const c = a[0] + a[1]
      scale.push(c)
      alpha.push(a.map((v) => v / c))
    }
    const beta = Array.from({ length: T }, () => [1, 1])
    for (let t = T - 2; t >= 0; t--) {
      const b = [0, 1].map((i) => [0, 1].reduce((s, j) => s + P[i][j] * density(x[t + 1], mean[j], vol[j]) * beta[t + 1][j], 0))
      beta[t] = b.map((v) => v / scale[t + 1])
    }
    gamma = alpha.map((a, t) => {
      const g = [a[0] * beta[t][0], a[1] * beta[t][1]]
      const s = g[0] + g[1]
      return [g[0] / s, g[1] / s]
    })
    // Transitions attendues
    const xi = [
      [0, 0],
      [0, 0],
    ]
    for (let t = 0; t < T - 1; t++) {
      let total = 0
      const m = [0, 1].map((i) => [0, 1].map((j) => alpha[t][i] * P[i][j] * density(x[t + 1], mean[j], vol[j]) * beta[t + 1][j]))
      for (const row of m) for (const v of row) total += v
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) xi[i][j] += m[i][j] / total
    }
    pi = gamma[0]
    P = xi.map((row) => row.map((v) => v / (row[0] + row[1])))
    mean = [0, 1].map((j) => gamma.reduce((s, g, t) => s + g[j] * x[t], 0) / gamma.reduce((s, g) => s + g[j], 0))
    vol = [0, 1].map((j) =>
      Math.max(0.01, Math.sqrt(gamma.reduce((s, g, t) => s + g[j] * (x[t] - mean[j]) ** 2, 0) / gamma.reduce((s, g) => s + g[j], 0))),
    )
    const next = scale.reduce((s, c) => s + Math.log(c), 0)
    if (Math.abs(next - loglik) < 1e-10) {
      loglik = next
      break
    }
    loglik = next
  }
  // Régime 0 : la plus forte moyenne (expansion)
  if (mean[0] < mean[1]) {
    mean = [mean[1], mean[0]]
    vol = [vol[1], vol[0]]
    P = [
      [P[1][1], P[1][0]],
      [P[0][1], P[0][0]],
    ]
    gamma = gamma.map((g) => [g[1], g[0]])
  }
  return { mean, vol, P, gamma, loglik }
}

/** Durée moyenne d'un régime, en années : 1 / (1 - probabilité d'y rester). */
export const duration = (P, j) => 1 / (1 - P[j][j])

/** Part du temps passée dans chaque régime à long terme (distribution stationnaire). */
export function stationary(P) {
  const crisis = P[0][1] / (P[0][1] + P[1][0])
  return [1 - crisis, crisis]
}

/** Moyennes et covariances des séries dans chaque régime, pondérées par les probabilités `gamma`. */
export function regimeSeries(gamma) {
  return [0, 1].map((j) => {
    const weights = gamma.map((g) => g[j])
    const total = weights.reduce((s, w) => s + w, 0)
    const mean = Object.fromEntries(SERIES.map((s) => [s, RETURNS[s].reduce((acc, r, t) => acc + weights[t] * r, 0) / total]))
    const cov = Object.fromEntries(
      SERIES.map((a) => [
        a,
        Object.fromEntries(SERIES.map((b) => [b, RETURNS[a].reduce((acc, r, t) => acc + weights[t] * (r - mean[a]) * (RETURNS[b][t] - mean[b]), 0) / total])),
      ]),
    )
    return { mean, cov }
  })
}

/** Rendement attendu et volatilité d'un portefeuille (poids par série) dans un régime. */
export function regimePortfolio(weights, regime) {
  const entries = Object.entries(weights)
  const mean = entries.reduce((s, [series, w]) => s + w * regime.mean[series], 0)
  let variance = 0
  for (const [a, wa] of entries) for (const [b, wb] of entries) variance += wa * wb * regime.cov[a][b]
  return { mean, vol: Math.sqrt(Math.max(0, variance)) }
}

/** Le modèle estimé sur les actions, avec les séries par régime (calculé une fois). */
export const MODEL = (() => {
  const fit = fitRegimes(RETURNS.stocks)
  return { ...fit, years: YEARS, series: regimeSeries(fit.gamma) }
})()

/** Tirage normal centré réduit (Box-Muller). */
function normal(random) {
  let u = 0
  while (u === 0) u = random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random())
}

/**
 * Trajectoires à régimes : projectRuns de lib/projection.js, plus `crisisShare` (part des années passées en crise,
 * par tirage, dans l'ordre des tirages) et `outcomes` ([{ share, final, reached }] par tirage).
 * options : { runs, seed, start, contribution, months, goal, inflation }
 */
export function runRegimes(weights, { runs = RUNS, seed = 1973, start, contribution = 0, months, goal = null, inflation = 0 }, model = MODEL) {
  const params = model.series.map((regime) => regimePortfolio(weights, regime))
  const random = randomGenerator(seed)
  const last = model.gamma[model.gamma.length - 1]
  const years = Math.ceil(months / 12)
  const outcomes = []
  let current = -1
  let state = 0
  let crisisYears = 0
  const result = projectRuns(
    (run, k) => {
      if (run !== current) {
        current = run
        crisisYears = 0
        // Régime de 2025 (probabilité estimée), puis une transition pour la première année simulée
        state = random() < last[1] ? 1 : 0
      }
      state = random() < model.P[state][1] ? 1 : 0
      if (k < years) crisisYears += state
      return Math.max(-0.99, params[state].mean + params[state].vol * normal(random))
    },
    {
      runs,
      start,
      contribution,
      months,
      goal,
      inflation,
      onRun: (run, path) => outcomes.push({ share: crisisYears / years, final: path.final, reached: goal !== null && path.final >= goal }),
    },
  )
  return { ...result, params, outcomes }
}

/** Effet du temps passé en crise : tirages groupés par part d'années en crise, avec leur chance et leur médiane. */
export const CRISIS_BUCKETS = [
  [0, 0.15],
  [0.15, 0.3],
  [0.3, 0.45],
  [0.45, 1.01],
]

export function crisisEffect(outcomes) {
  return CRISIS_BUCKETS.map(([low, high]) => {
    const group = outcomes.filter((o) => o.share >= low && o.share < high)
    const finals = group.map((o) => o.final).sort((a, b) => a - b)
    return {
      low,
      high: Math.min(1, high),
      share: group.length / outcomes.length,
      chance: group.length ? group.filter((o) => o.reached).length / group.length : null,
      median: finals.length ? finals[Math.floor((finals.length - 1) / 2)] : null,
    }
  })
}
