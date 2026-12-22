// Projections jusqu'à un objectif, communes aux méthodes de Simulation qui avancent dans le temps (Scenarios,
// Bootstrap, Regimes, Macro factors). Fonctions pures : testables sans navigateur.
//
// Modèle : le patrimoine de départ est placé selon la répartition testée, rééquilibrée chaque 1er janvier ; chaque
// année a un rendement (fixe, ou tiré au hasard selon la méthode), réparti à rythme constant sur ses douze mois ;
// le versement mensuel s'ajoute à la fin de chaque mois. Montants courants (avant inflation), sans frais ni impôts.

import { RETURNS, YEARS } from './backtestData.js'

/** Centiles de l'éventail, comme Monte Carlo : 10, 25, 50, 75 et 90 %. */
export const PERCENTILES = [0.1, 0.25, 0.5, 0.75, 0.9]

/**
 * Valeurs d'une trajectoire en fin de chaque année et au dernier mois : [{ month, value }], plus le premier mois où
 * l'objectif est atteint (`reached`, ou null). `yearReturn(k)` : rendement de l'année k (0 = la première).
 */
export function projectPath(yearReturn, { start, contribution = 0, months, goal = null }) {
  const checkpoints = []
  let value = Math.max(0, start)
  let reached = goal !== null && value >= goal ? 0 : null
  let factor = 1
  for (let m = 1; m <= months; m++) {
    if ((m - 1) % 12 === 0) factor = (1 + yearReturn((m - 1) / 12)) ** (1 / 12)
    value = Math.max(0, value * factor + contribution)
    if (reached === null && goal !== null && value >= goal) reached = m
    if (m % 12 === 0 || m === months) checkpoints.push({ month: m, value })
  }
  return { checkpoints, reached, final: value }
}

/** Centile p (0..1) d'un tableau trié. */
export function quantile(sorted, p) {
  if (!sorted.length) return 0
  const index = (sorted.length - 1) * p
  const low = Math.floor(index)
  const high = Math.ceil(index)
  return sorted[low] + (sorted[high] - sorted[low]) * (index - low)
}

/**
 * Toutes les trajectoires d'une méthode au hasard : `drawYear(run, k)` donne le rendement de l'année k du tirage.
 * Renvoie { checkpoints: [{ month, values: [p10..p90] }], goalChance, everChance, medianReachMonth, finals (triés) }.
 * `goalChance` : part des tirages au-dessus de l'objectif au dernier mois (sa date), la même définition que Monte Carlo ;
 * `everChance` : part de ceux qui l'atteignent au moins une fois d'ici là, même s'ils repassent dessous ensuite.
 * `onRun(run, path)` (facultatif) reçoit chaque trajectoire (projectPath) : pour relier un résultat à son tirage.
 */
export function projectRuns(drawYear, { runs, start, contribution, months, goal = null, onRun = null }) {
  const width = Math.ceil(months / 12)
  const columns = Array.from({ length: width }, () => new Float64Array(runs))
  const finals = new Float64Array(runs)
  const reachedMonths = []
  let reached = 0
  let checkpointMonths = []
  for (let r = 0; r < runs; r++) {
    const path = projectPath((k) => drawYear(r, k), { start, contribution, months, goal })
    path.checkpoints.forEach((point, c) => (columns[c][r] = point.value))
    if (r === 0) checkpointMonths = path.checkpoints.map((point) => point.month)
    finals[r] = path.final
    onRun?.(r, path)
    if (path.reached !== null) {
      reached++
      reachedMonths.push(path.reached)
    }
  }
  const sorted = columns.map((column) => column.sort())
  reachedMonths.sort((a, b) => a - b)
  return {
    checkpoints: checkpointMonths.map((month, c) => ({ month, values: PERCENTILES.map((p) => quantile(sorted[c], p)) })),
    goalChance: goal === null ? null : finals.filter((value) => value >= goal).length / runs,
    everChance: goal === null ? null : reached / runs,
    finals: finals.sort(),
    // Mois où la moitié des tirages a atteint l'objectif (null si moins de la moitié l'atteint)
    medianReachMonth: goal !== null && reached >= runs / 2 ? reachedMonths[Math.ceil(runs / 2) - 1] : null,
  }
}

/** Rendement d'un portefeuille (poids par série) pour l'année d'index i des données historiques. */
export function weightedYear(weights, i) {
  let r = 0
  for (const [series, weight] of Object.entries(weights)) r += weight * RETURNS[series][i]
  return r
}

/** Rendements annuels d'une série (son nom), ou la liste elle-même (celle d'un portefeuille), à partir de YEARS[0]. */
const yearly = (series) => (Array.isArray(series) ? series : RETURNS[series])

/** Rendement annualisé (géométrique) d'une série sur ses données, de `from` à `to` inclus. */
export function annualized(series, from = YEARS[0], to = YEARS[YEARS.length - 1]) {
  const list = yearly(series).slice(from - YEARS[0], to - YEARS[0] + 1)
  return list.reduce((value, r) => value * (1 + r), 1) ** (1 / list.length) - 1
}

/** Rendements annualisés de toutes les périodes de `length` années consécutives d'une série, triés. */
export function rollingAnnualized(series, length) {
  const list = yearly(series)
  const out = []
  for (let i = 0; i + length <= list.length; i++) {
    let value = 1
    for (let k = i; k < i + length; k++) value *= 1 + list[k]
    out.push(value ** (1 / length) - 1)
  }
  return out.sort((a, b) => a - b)
}

/** Nombre de mois entre deux dates « AAAA-MM-JJ » (au mois près). */
export function monthsBetween(fromIso, toIso) {
  const [y1, m1] = fromIso.split('-').map(Number)
  const [y2, m2] = toIso.split('-').map(Number)
  return (y2 - y1) * 12 + (m2 - m1)
}

/** Date « AAAA-MM-01 » située `months` mois après `fromIso`. */
export function addMonths(fromIso, months) {
  const [y, m] = fromIso.split('-').map(Number)
  const total = y * 12 + (m - 1) + months
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`
}
