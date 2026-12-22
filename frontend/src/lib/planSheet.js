// Ce que ta feuille apporte à ton plan (lib/plan.js) : patrimoine financier net d'aujourd'hui, versement moyen, prochaine
// ligne d'objectif. Utilisé par composables/usePlan.js (Simulation, Models) et Annual review.

import { averageContribution, readGoals, readPortfolio } from './simulation.js'
import { withoutUsage } from './usageWealth.js'

const attempt = (fn) => {
  try {
    return fn()
  } catch {
    return null // onglet absent, ou sans les colonnes attendues
  }
}

/**
 * Lecture des tables (null si absentes) ; `usage` : sous-types d'usage choisis, `today` : AAAA-MM-JJ.
 * Renvoie { positions: { assets, debt, date } de ton patrimoine financier | null, from: date des positions, start:
 * patrimoine financier net | null, average: versement moyen | null, goal: { iso, amount } | null }.
 */
export function readPlanSheet({ portfolio = null, inout = null, history = null, usage = [], today }) {
  const positions = portfolio ? attempt(() => readPortfolio(withoutUsage(portfolio, usage))) : null
  // Sans aucune ligne financière, la date reste celle des positions
  const from = positions?.date || attempt(() => readPortfolio(portfolio).date) || today
  return {
    positions: positions ? { ...positions, date: from } : null,
    from,
    start: positions ? positions.assets.reduce((sum, asset) => sum + asset.amount, 0) - positions.debt : null,
    average: inout ? attempt(() => averageContribution(inout, today)) : null,
    goal: history ? (attempt(() => readGoals(history, from)[0]) ?? null) : null,
  }
}
