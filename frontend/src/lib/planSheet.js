// Ce que ta feuille apporte à ton plan (lib/plan.js) : patrimoine financier net d'aujourd'hui, versement moyen, prochaine
// ligne d'objectif. Utilisé par composables/usePlan.js (Plan) et Annual review.

import { averageNet, marketRows } from './market.js'
import { assumptionFor, averageContribution, readGoals, readPortfolio } from './simulation.js'
import { financialShares } from './target.js'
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
 * patrimoine financier net | null, average: versement moyen | null, goal: { iso, amount } | null, rate: rendement moyen
 * net de frais | null }. `market` : tes hypothèses (lib/market.js) ; `target` : ta cible (lib/modelTarget.js). Chaque actif
 * des positions porte ses hypothèses (`assumption`), pour Monte Carlo.
 */
export function readPlanSheet({ portfolio = null, inout = null, history = null, usage = [], market = {}, target = null, today }) {
  const positions = portfolio ? attempt(() => readPortfolio(withoutUsage(portfolio, usage))) : null
  // Sans aucune ligne financière, la date reste celle des positions
  const from = positions?.date || attempt(() => readPortfolio(portfolio).date) || today
  const rows = portfolio ? (attempt(() => marketRows(withoutUsage(portfolio, usage), market)) ?? []) : []
  const net = Object.fromEntries(rows.map((row) => [row.key, row.net]))
  const assets = positions?.assets.map((asset) => {
    const a = assumptionFor(asset.name)
    return asset.name in net ? { ...asset, assumption: { ...a, mu: net[asset.name] / 100, fees: false, market: true } } : asset
  })
  const shares = target?.basis === 'types' ? financialShares(target, Object.fromEntries(rows.map((row) => [row.key, row.amount]))) : null
  return {
    rate: averageNet(rows, shares),
    positions: positions ? { ...positions, assets, date: from } : null,
    from,
    start: positions ? positions.assets.reduce((sum, asset) => sum + asset.amount, 0) - positions.debt : null,
    average: inout ? attempt(() => averageContribution(inout, today)) : null,
    goal: history ? (attempt(() => readGoals(history, from)[0]) ?? null) : null,
  }
}
