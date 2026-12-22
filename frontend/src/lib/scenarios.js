// Page Scenarios de la rubrique Simulation (/simulation/scenarios) : trois projections sans hasard (pessimiste,
// centrale, optimiste) jusqu'à ton objectif, avec un rendement fixe par classe d'actifs. Fonctions pures.
//
// Rendements proposés, par classe d'actifs (série historique de CLASS_SERIES, lib/backtest.js ; Damodaran, 1928-2025) :
// - central : le rendement annualisé de la série sur toute la période ;
// - pessimiste et optimiste : les 10 % les moins bons et les 10 % les meilleurs des rendements annualisés sur toutes
//   les périodes de même durée que ton horizon (entre 5 et 30 ans) : 10e et 90e centiles.
// Le rendement du portefeuille suit la même règle, sur ses propres rendements annuels (répartition rééquilibrée chaque
// année) : il n'est pas la moyenne de ceux des classes, dont les mauvaises périodes ne tombent pas ensemble. Chaque
// rendement se modifie à la main : le portefeuille bouge alors de l'écart, à hauteur de la part de la classe.

import { CLASS_SERIES, portfolioReturns } from './backtest.js'
import { LAST_YEAR, YEARS } from './backtestData.js'
import { annualized, projectPath, quantile, rollingAnnualized } from './projection.js'

export const SCENARIOS = ['pessimistic', 'central', 'optimistic']

/** Durée des périodes historiques comparées à ton horizon : entre 5 et 30 ans. */
export const windowYears = (months) => Math.min(30, Math.max(5, Math.round(months / 12)))

/** Rendements proposés d'une série (son nom ou ses rendements annuels) : { pessimistic, central, optimistic } (fractions). */
export function seriesDefaults(series, years) {
  const rolling = rollingAnnualized(series, years)
  return { pessimistic: quantile(rolling, 0.1), central: annualized(series), optimistic: quantile(rolling, 0.9) }
}

/** Rendements proposés pour chaque classe d'actifs, en % à une décimale : { scenario: { classe: % } }. */
export function defaultReturns(classes, years) {
  const out = Object.fromEntries(SCENARIOS.map((scenario) => [scenario, {}]))
  for (const cls of classes) {
    const values = seriesDefaults(CLASS_SERIES[cls].series, years)
    for (const scenario of SCENARIOS) out[scenario][cls] = Math.round(values[scenario] * 1000) / 10
  }
  return out
}

/** Rendements proposés du portefeuille entier, d'après ses propres périodes : { pessimistic, central, optimistic }. */
export function portfolioDefaults(tested, years) {
  return seriesDefaults(portfolioReturns(tested.weights, YEARS[0], LAST_YEAR).map((row) => row.r), years)
}

/**
 * Rendement annuel du portefeuille testé dans chaque scénario (fractions) : celui de ses propres périodes, plus, pour
 * chaque classe modifiée à la main, sa part × (rendement saisi − rendement proposé). `edited` : { scenario: { classe: % } }.
 */
export function scenarioReturns(tested, edited, years) {
  const rates = { ...portfolioDefaults(tested, years) }
  for (const row of tested.classes) {
    const proposed = seriesDefaults(CLASS_SERIES[row.cls].series, years)
    for (const scenario of SCENARIOS) {
      const value = edited?.[scenario]?.[row.cls]
      if (value !== undefined && value !== null && Number.isFinite(Number(value))) rates[scenario] += row.share * (Number(value) / 100 - proposed[scenario])
    }
  }
  return rates
}

/**
 * Les trois scénarios : [{ key, rate, checkpoints: [{ month, value }], reached (mois ou null), final }].
 * `edited` : rendements modifiés à la main (scenarioReturns).
 */
export function runScenarios(tested, edited, { start, contribution, months, goal, inflation = 0 }) {
  const rates = scenarioReturns(tested, edited, windowYears(months))
  return SCENARIOS.map((key) => ({ key, rate: rates[key], ...projectPath(() => rates[key], { start, contribution, months, goal, inflation }) }))
}
