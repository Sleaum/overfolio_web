// Comparaison des méthodes de Projection (components/plan/ProjectionCompare.vue) : les mêmes calculs que chaque page, avec
// les mêmes réglages et les mêmes graines, réduits à une ligne. Fonction pure, lancée dans le Web Worker.
// Montants en monnaie d'aujourd'hui. Compound, calculé d'un trait, n'y est pas.

import { DEFAULT_BLOCK, runBootstrap } from './bootstrap.js'
import { runMacro } from './macro.js'
import { quantile } from './projection.js'
import { runRegimes } from './regimes.js'
import { runScenarios } from './scenarios.js'
import { simulate } from './simulation.js'

/** Une ligne d'une méthode qui tire des trajectoires : chance, mauvais cas (10 %), médiane, bon cas (90 %). */
function fromRuns(run) {
  return {
    chance: run.goalChance,
    bad: quantile(run.finals, 0.1),
    median: quantile(run.finals, 0.5),
    good: quantile(run.finals, 0.9),
    reach: run.medianReachMonth,
  }
}

/**
 * @param {object} o
 * @param {object | null} o.monteCarlo paramètres de simulate() (monteCarloParams), ou null
 * @param {object | null} o.tested partie testable du portefeuille (testable de lib/backtest.js), ou null
 * @param {object} o.options { start, contribution, months, goal, inflation } (useProjection)
 * @param {number} [o.block] taille des blocs choisie sur Bootstrap
 * @param {object} [o.returns] rendements saisis sur Scenarios
 * @returns {object} une entrée par méthode calculable : { chance, bad, median, good, reach (mois ou null) }
 */
export function compareMethods({ monteCarlo, tested, options, block = DEFAULT_BLOCK, returns = {} }) {
  const out = {}
  if (monteCarlo) {
    const result = simulate(monteCarlo)
    const last = result.years[result.years.length - 1]
    const [bad, , median, , good] = last.real
    out.monteCarlo = { chance: result.goalChance, bad, median, good, reach: null, month: last.month }
  }
  if (tested) {
    const [pessimistic, central, optimistic] = runScenarios(tested, returns, options)
    out.scenarios = { chance: null, bad: pessimistic.final, median: central.final, good: optimistic.final, reach: central.reached }
    out.bootstrap = fromRuns(runBootstrap(tested.weights, { block, ...options }))
    out.regimes = fromRuns(runRegimes(tested.weights, options))
    out.macro = fromRuns(runMacro(tested.weights, options))
  }
  return out
}
