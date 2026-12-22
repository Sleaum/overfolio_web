// Page Parametric de la rubrique Plan (/plan/risk/parametric) : mesures de risque et de rendement calculées par
// des formules, sans tirage au hasard. Fonctions pures : testables sans navigateur.
//
// - Paramètres : moyenne, volatilité (écart type) et corrélations des rendements annuels des séries historiques
//   (lib/backtestData.js, Damodaran) sur la période choisie. Le portefeuille testé est exprimé en séries (poids de
//   testable(), lib/backtest.js) : rendement attendu w·μ, volatilité √(w·Σ·w).
// - Value-at-Risk paramétrique (loi normale) : la perte qui n'est dépassée qu'avec une probabilité de 5 % (ou 1 %) sur
//   l'horizon ; CVaR : la perte moyenne quand elle l'est. Sur un mois : moyenne / 12 et volatilité / √12.
// - Frontière efficiente de Markowitz, sans vente à découvert (poids entre 0 et 1, somme 1) : pour chaque rendement
//   visé, la répartition de plus faible volatilité. Calcul exact : avec six séries, chaque sous-ensemble de séries est
//   essayé (64 au plus) et la meilleure solution aux poids tous positifs est retenue.

import { RETURNS, YEARS } from './backtestData.js'

/** Séries utilisées, dans l'ordre des tableaux. */
export const PARAM_SERIES = ['stocks', 'smallCaps', 'bonds', 'bills', 'realEstate', 'gold']

/** Niveaux de confiance et quantiles de la loi normale. */
export const LEVELS = [
  { key: '95', confidence: 0.95, z: 1.6448536269514722 },
  { key: '99', confidence: 0.99, z: 2.3263478740408408 },
]

const density = (z) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)

/** Moyennes, volatilités, corrélations et covariances annuelles des séries, de `from` à `to` inclus. */
export function seriesStats(from = YEARS[0], to = YEARS[YEARS.length - 1]) {
  const slice = (s) => RETURNS[s].slice(from - YEARS[0], to - YEARS[0] + 1)
  const data = PARAM_SERIES.map(slice)
  const n = data[0].length
  const mean = data.map((list) => list.reduce((sum, r) => sum + r, 0) / n)
  const cov = data.map((a, i) => data.map((b, j) => a.reduce((sum, r, k) => sum + (r - mean[i]) * (b[k] - mean[j]), 0) / (n - 1)))
  const vol = cov.map((row, i) => Math.sqrt(row[i]))
  const corr = cov.map((row, i) => row.map((c, j) => c / (vol[i] * vol[j])))
  return { years: n, mean, vol, corr, cov }
}

/** Poids par série (objet { stocks: 0.6, … }) -> vecteur dans l'ordre de PARAM_SERIES. */
export const toVector = (weights) => PARAM_SERIES.map((s) => weights[s] ?? 0)

/** Rendement attendu et volatilité d'un vecteur de poids. */
export function portfolioStats(w, stats) {
  const mean = w.reduce((sum, wi, i) => sum + wi * stats.mean[i], 0)
  let variance = 0
  for (let i = 0; i < w.length; i++) for (let j = 0; j < w.length; j++) variance += w[i] * w[j] * stats.cov[i][j]
  return { mean, vol: Math.sqrt(Math.max(0, variance)) }
}

/**
 * VaR et CVaR (pertes, en fraction positive ; 0 si le calcul donne un gain) pour une moyenne et une volatilité
 * annuelles, sur `years` années (1/12 pour un mois).
 */
export function valueAtRisk(mean, vol, years, level) {
  const m = mean * years
  const s = vol * Math.sqrt(years)
  return {
    var: Math.max(0, -(m - level.z * s)),
    cvar: Math.max(0, -(m - (s * density(level.z)) / (1 - level.confidence))),
  }
}

/* ---------- Frontière efficiente ---------- */

/** Résout A·x = b (élimination de Gauss avec pivot partiel) ; null si le système est singulier. */
function solve(A, b) {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-14) return null
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c] / M[c][c]
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  return M.map((row, i) => row[n] / row[i])
}

/**
 * Répartition de plus faible volatilité, poids entre 0 et 1 de somme 1 ; si `target` est donné, de rendement attendu
 * égal à `target`. Renvoie le vecteur de poids, ou null si ce rendement est hors d'atteinte.
 */
export function minVariance(stats, target = null) {
  const n = stats.mean.length // six séries de Damodaran, ou trois actifs (lib/diversifier.js)
  let best = null
  let bestVariance = Infinity
  for (let mask = 1; mask < 1 << n; mask++) {
    const idx = []
    for (let i = 0; i < n; i++) if (mask & (1 << i)) idx.push(i)
    const k = idx.length
    // Conditions de Lagrange sur le sous-ensemble : Σ_S w - λ1·1 - λ2·μ = 0, 1·w = 1, (μ·w = target)
    const constraints = target === null ? 1 : 2
    const size = k + constraints
    const A = Array.from({ length: size }, () => new Array(size).fill(0))
    const b = new Array(size).fill(0)
    idx.forEach((i, r) => {
      idx.forEach((j, c) => (A[r][c] = 2 * stats.cov[i][j]))
      A[r][k] = -1
      A[k][r] = 1
      if (constraints === 2) {
        A[r][k + 1] = -stats.mean[i]
        A[k + 1][r] = stats.mean[i]
      }
    })
    b[k] = 1
    if (constraints === 2) b[k + 1] = target
    const x = solve(A, b)
    if (!x) continue
    const w = new Array(n).fill(0)
    let feasible = true
    idx.forEach((i, r) => {
      if (x[r] < -1e-9) feasible = false
      w[i] = Math.max(0, x[r])
    })
    if (!feasible) continue
    const variance = portfolioStats(w, stats).vol ** 2
    if (variance < bestVariance - 1e-15) {
      bestVariance = variance
      best = w
    }
  }
  if (!best) return null
  const sum = best.reduce((s, x) => s + x, 0)
  return best.map((x) => x / sum)
}

/** Points de la frontière, du portefeuille de variance minimale à la série de meilleur rendement : [{ mean, vol, w }]. */
export function frontier(stats, points = 40) {
  const gmv = minVariance(stats)
  const low = portfolioStats(gmv, stats).mean
  const high = Math.max(...stats.mean)
  const out = [{ ...portfolioStats(gmv, stats), w: gmv }]
  for (let k = 1; k <= points; k++) {
    const target = low + ((high - low) * k) / points
    const w = minVariance(stats, target)
    if (w) out.push({ ...portfolioStats(w, stats), w })
  }
  return out
}

/** Sur la frontière, la répartition de même volatilité que `vol` et de meilleur rendement (par dichotomie), ou null. */
export function sameRisk(stats, vol) {
  const curve = frontier(stats, 60)
  if (vol < curve[0].vol || vol > curve[curve.length - 1].vol) return null
  let lo = curve[0].mean
  let hi = curve[curve.length - 1].mean
  let best = null
  for (let step = 0; step < 50; step++) {
    const mid = (lo + hi) / 2
    const w = minVariance(stats, mid)
    if (!w) break
    const p = portfolioStats(w, stats)
    best = { ...p, w }
    if (p.vol > vol) hi = mid
    else lo = mid
  }
  return best
}

/** Sur la frontière, la répartition de même rendement que `mean` et de plus faible volatilité, ou null. */
export function sameReturn(stats, mean) {
  const w = minVariance(stats, mean)
  return w ? { ...portfolioStats(w, stats), w } : null
}
