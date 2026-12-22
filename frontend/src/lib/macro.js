// Page Macro factors de la rubrique Simulation (/simulation/macro-factors) : l'inflation, la croissance et les taux
// simulés ensemble, et les rendements des actifs qui en découlent. Fonctions pures : testables sans navigateur.
//
// Modèle, estimé sur 1930-2025 (lib/macroData.js pour les variables, lib/backtestData.js pour les rendements) :
// - facteurs : inflation, croissance du PIB réel et variation du taux à 10 ans sur l'année ;
// - sensibilités : chaque série de rendements est expliquée par ces trois facteurs (régression linéaire, moindres
//   carrés) ; ce qui reste (le résidu) est le hasard propre aux marchés ;
// - dynamique : inflation, croissance et niveau du taux à 10 ans suivent ensemble un VAR(1) (chaque variable dépend
//   des trois de l'année précédente), avec des chocs corrélés, en partant des valeurs de 2025 ;
// - portefeuille : son rendement d'une année est la somme pondérée des séries, soit sa sensibilité aux facteurs
//   appliquée aux facteurs simulés, plus un résidu tiré d'une loi normale de même écart type que ses résidus passés.

import { RETURNS, YEARS } from './backtestData.js'
import { MACRO, MACRO_YEARS } from './macroData.js'
import { projectRuns } from './projection.js'
import { randomGenerator } from './simulation.js'

export const RUNS = 3000
export const FACTORS = ['inflation', 'growth', 'rateChange']
export const MACRO_SERIES = ['stocks', 'smallCaps', 'bonds', 'bills', 'realEstate', 'gold']
const FIRST = 1930
const LAST = MACRO_YEARS[MACRO_YEARS.length - 1]

const macroAt = (key, year) => MACRO[key][year - MACRO_YEARS[0]]
const returnAt = (series, year) => RETURNS[series][year - YEARS[0]]

/** Facteurs d'une année : [inflation, croissance, variation du taux à 10 ans]. */
export const factorsOf = (year) => [macroAt('inflation', year), macroAt('growth', year), macroAt('rate', year) - macroAt('rate', year - 1)]

/** Années d'estimation. */
export const SAMPLE = Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i)

/* ---------- Algèbre ---------- */

const transpose = (A) => A[0].map((_, j) => A.map((row) => row[j]))
const multiply = (A, B) => A.map((row) => B[0].map((_, j) => row.reduce((s, a, k) => s + a * B[k][j], 0)))

function inverse(A) {
  const n = A.length
  const M = A.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    ;[M[c], M[p]] = [M[p], M[c]]
    const pivot = M[c][c]
    for (let k = 0; k < 2 * n; k++) M[c][k] /= pivot
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c]
      for (let k = 0; k < 2 * n; k++) M[r][k] -= f * M[c][k]
    }
  }
  return M.map((row) => row.slice(n))
}

/** Moindres carrés : coefficients de y sur les colonnes de X (avec la constante en première colonne). */
function ols(X, y) {
  const Xt = transpose(X)
  const beta = multiply(inverse(multiply(Xt, X)), multiply(Xt, y.map((v) => [v]))).map((row) => row[0])
  const fitted = X.map((row) => row.reduce((s, x, k) => s + x * beta[k], 0))
  const residuals = y.map((v, i) => v - fitted[i])
  const mean = y.reduce((s, v) => s + v, 0) / y.length
  const total = y.reduce((s, v) => s + (v - mean) ** 2, 0)
  const r2 = 1 - residuals.reduce((s, e) => s + e * e, 0) / total
  return { beta, residuals, r2 }
}

/** Décomposition de Cholesky (matrice symétrique définie positive). */
export function cholesky(S) {
  const n = S.length
  const L = Array.from({ length: n }, () => new Array(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = S[i][j]
      for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k]
      L[i][j] = i === j ? Math.sqrt(Math.max(sum, 1e-12)) : sum / L[j][j]
    }
  }
  return L
}

/* ---------- Estimation ---------- */

/** Sensibilités de chaque série : { series: { alpha, beta: [inflation, croissance, taux], r2, residuals } }. */
export function sensitivities() {
  const X = SAMPLE.map((year) => [1, ...factorsOf(year)])
  return Object.fromEntries(
    MACRO_SERIES.map((series) => {
      const fit = ols(
        X,
        SAMPLE.map((year) => returnAt(series, year)),
      )
      return [series, { alpha: fit.beta[0], beta: fit.beta.slice(1), r2: fit.r2, residuals: fit.residuals }]
    }),
  )
}

/** VAR(1) sur [inflation, croissance, taux à 10 ans] : { c, A (3×3), L (Cholesky des chocs), last (2025) }. */
export function fitVar() {
  const level = (year) => [macroAt('inflation', year), macroAt('growth', year), macroAt('rate', year)]
  const years = SAMPLE.slice(1)
  const X = years.map((year) => [1, ...level(year - 1)])
  const fits = [0, 1, 2].map((k) => ols(X, years.map((year) => level(year)[k])))
  const c = fits.map((fit) => fit.beta[0])
  const A = fits.map((fit) => fit.beta.slice(1))
  const n = years.length
  const cov = [0, 1, 2].map((i) => [0, 1, 2].map((j) => fits[i].residuals.reduce((s, e, t) => s + e * fits[j].residuals[t], 0) / (n - 4)))
  return { c, A, cov, L: cholesky(cov), last: level(LAST) }
}

/** Le modèle estimé, calculé une fois. */
export const MODEL = { sensitivities: sensitivities(), var: fitVar() }

/** Sensibilités du portefeuille (poids par série) : { alpha, beta, residualVol }. */
export function portfolioSensitivity(weights, model = MODEL) {
  const entries = Object.entries(weights).filter(([series]) => model.sensitivities[series])
  const alpha = entries.reduce((s, [series, w]) => s + w * model.sensitivities[series].alpha, 0)
  const beta = [0, 1, 2].map((k) => entries.reduce((s, [series, w]) => s + w * model.sensitivities[series].beta[k], 0))
  const residuals = SAMPLE.map((_, t) => entries.reduce((s, [series, w]) => s + w * model.sensitivities[series].residuals[t], 0))
  const residualVol = Math.sqrt(residuals.reduce((s, e) => s + e * e, 0) / (residuals.length - 4))
  return { alpha, beta, residualVol }
}

/* ---------- Situations ---------- */

/** Situations : inflation forte (plus de 4 %) ou non, taux en hausse ou non, récession (croissance négative) ou non. */
export const HIGH_INFLATION = 0.04
export const situationOf = (inflation, growth, rateChange) =>
  `${inflation > HIGH_INFLATION ? 'hot' : 'calm'}-${rateChange > 0 ? 'up' : 'down'}-${growth < 0 ? 'recession' : 'growth'}`
export const SITUATIONS = ['hot', 'calm'].flatMap((i) => ['up', 'down'].flatMap((r) => ['recession', 'growth'].map((g) => `${i}-${r}-${g}`)))

/** Années passées par situation : { situation: [années] }. */
export function historicalSituations() {
  const out = Object.fromEntries(SITUATIONS.map((key) => [key, []]))
  for (const year of SAMPLE) out[situationOf(...factorsOf(year))].push(year)
  return out
}

/** Années passées par situation, avec le rendement moyen qu'y a eu le portefeuille : { situation: { years, mean } }. */
export function historicalPortfolio(weights) {
  const byYear = historicalSituations()
  return Object.fromEntries(
    Object.entries(byYear).map(([key, years]) => {
      const returns = years.map((year) => Object.entries(weights).reduce((s, [series, w]) => s + w * returnAt(series, year), 0))
      return [key, { years, mean: returns.length ? returns.reduce((s, r) => s + r, 0) / returns.length : null }]
    }),
  )
}

/* ---------- Simulation ---------- */

/** Tirage normal centré réduit (Box-Muller). */
function normal(random) {
  let u = 0
  while (u === 0) u = random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random())
}

/**
 * Trajectoires : projectRuns de lib/projection.js, plus
 * - factors : par facteur affiché (inflation, croissance, taux à 10 ans), les centiles [p10..p90] de chaque année ;
 * - situations : { situation: { years (nombre d'années simulées), mean (rendement moyen du portefeuille) } } ;
 * - realFinals : patrimoine final de chaque tirage en monnaie d'aujourd'hui (divisé par la hausse des prix), trié.
 * options : { runs, seed, start, contribution, months, goal, inflation }
 */
export function runMacro(weights, { runs = RUNS, seed = 1974, start, contribution = 0, months, goal = null, inflation = 0 }, model = MODEL) {
  const p = portfolioSensitivity(weights, model)
  const { c, A, L, last } = model.var
  const random = randomGenerator(seed)
  const years = Math.ceil(months / 12)
  const paths = { inflation: [], growth: [], rate: [] }
  const tally = Object.fromEntries(SITUATIONS.map((key) => [key, { years: 0, sum: 0 }]))
  const realFinals = new Float64Array(runs)
  let current = -1
  let state = last
  let prices = 1
  const result = projectRuns(
    (run, k) => {
      if (run !== current) {
        current = run
        state = last
        prices = 1
        for (const key of Object.keys(paths)) paths[key][run] = new Float64Array(years)
      }
      const z = [normal(random), normal(random), normal(random)]
      const next = [0, 1, 2].map((i) => c[i] + A[i].reduce((s, a, j) => s + a * state[j], 0) + L[i].reduce((s, l, j) => s + l * z[j], 0))
      const factors = [next[0], next[1], next[2] - state[2]]
      state = next
      const r = Math.max(-0.99, p.alpha + p.beta.reduce((s, b, j) => s + b * factors[j], 0) + p.residualVol * normal(random))
      if (k < years) {
        paths.inflation[run][k] = next[0]
        paths.growth[run][k] = next[1]
        paths.rate[run][k] = next[2]
        const situation = tally[situationOf(...factors)]
        situation.years++
        situation.sum += r
        prices *= 1 + next[0]
      }
      return r
    },
    {
      runs,
      start,
      contribution,
      months,
      goal,
      inflation,
      onRun: (run, path) => (realFinals[run] = (path.final * (1 + inflation) ** (months / 12)) / prices),
    },
  )
  const quantiles = (list) => {
    const sorted = Float64Array.from(list).sort()
    return [0.1, 0.25, 0.5, 0.75, 0.9].map((q) => sorted[Math.round((sorted.length - 1) * q)])
  }
  const factors = Object.fromEntries(
    Object.entries(paths).map(([key, list]) => [key, Array.from({ length: years }, (_, k) => quantiles(list.map((path) => path[k])))]),
  )
  const total = runs * years
  const situations = Object.fromEntries(
    Object.entries(tally).map(([key, value]) => [key, { share: value.years / total, mean: value.years ? value.sum / value.years : null }]),
  )
  return { ...result, factors, situations, realFinals: realFinals.sort(), sensitivity: p }
}
