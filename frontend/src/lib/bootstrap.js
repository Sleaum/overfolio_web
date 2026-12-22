// Page Bootstrap de la rubrique Simulation (/simulation/bootstrap) : des milliers de trajectoires faites de vraies
// années de marché (1928-2025, lib/backtestData.js), tirées au hasard par blocs d'années consécutives. Fonctions pures.
//
// - Chaque tirage enchaîne des blocs de `block` années consécutives, chacun commençant à une année prise au hasard ;
//   un bloc qui dépasse 2025 continue en 1928 (bootstrap « circulaire » : chaque année a la même chance d'être tirée).
//   Les séries d'une même année restent ensemble : leurs corrélations sont gardées. Avec des blocs d'un an, les années
//   sont tirées une à une, sans leurs enchaînements (krach puis reprise, inflation qui dure…).
// - Comparaison « Monte Carlo » : les rendements annuels du portefeuille sont tirés d'une loi normale de même moyenne
//   et de même volatilité que les vraies années : la différence montre ce que la loi normale ne voit pas.
// - Projection mois par mois jusqu'à l'objectif : lib/projection.js (rééquilibrage annuel, versements mensuels).

import { YEARS } from './backtestData.js'
import { projectRuns, weightedYear } from './projection.js'
import { randomGenerator } from './simulation.js'

export const RUNS = 5000
export const BLOCKS = [1, 2, 3, 5, 10]
export const DEFAULT_BLOCK = 5

/** Rendements historiques du portefeuille (poids par série), une valeur par année de données. */
export const historicalReturns = (weights) => YEARS.map((_, i) => weightedYear(weights, i))

/** Indices des `years` années d'un tirage : blocs de `block` années consécutives, circulaires. */
export function blockSequence(random, n, block, years) {
  const out = []
  while (out.length < years) {
    const first = Math.floor(random() * n)
    for (let k = 0; k < block && out.length < years; k++) out.push((first + k) % n)
  }
  return out
}

/** Tirage normal centré réduit (Box-Muller). */
function normal(random) {
  let u = 0
  while (u === 0) u = random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random())
}

/** Moyenne et volatilité (écart type sur n - 1) d'une liste de rendements. */
export function meanVol(list) {
  const mean = list.reduce((sum, r) => sum + r, 0) / list.length
  const vol = Math.sqrt(list.reduce((sum, r) => sum + (r - mean) ** 2, 0) / (list.length - 1))
  return { mean, vol }
}

/**
 * Bootstrap par blocs : { checkpoints, goalChance, finals, medianReachMonth } (projectRuns de lib/projection.js).
 * options : { block, runs, seed, start, contribution, months, goal, inflation }
 */
export function runBootstrap(weights, { block = DEFAULT_BLOCK, runs = RUNS, seed = 1928, start, contribution = 0, months, goal = null, inflation = 0 }) {
  const history = historicalReturns(weights)
  const random = randomGenerator(seed)
  const years = Math.ceil(months / 12)
  let current = -1
  let sequence = []
  return projectRuns(
    (run, k) => {
      if (run !== current) {
        current = run
        sequence = blockSequence(random, history.length, block, years)
      }
      return history[sequence[k]]
    },
    { runs, start, contribution, months, goal, inflation },
  )
}

/** Même projection, rendements tirés d'une loi normale de même moyenne et volatilité (jamais sous -100 %). */
export function runNormal(weights, { runs = RUNS, seed = 1929, start, contribution = 0, months, goal = null, inflation = 0 }) {
  const { mean, vol } = meanVol(historicalReturns(weights))
  const random = randomGenerator(seed)
  return projectRuns(() => Math.max(-0.99, mean + vol * normal(random)), { runs, start, contribution, months, goal, inflation })
}
