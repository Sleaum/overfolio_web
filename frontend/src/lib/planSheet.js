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

const sumOf = (shares) => Object.values(shares ?? {}).reduce((sum, value) => sum + (Number(value) || 0), 0)

/**
 * Tes actifs pour la projection (lib/target.js, projectTotals) : { mix: [{ key, label, weight, share, rate, amount }],
 * mixBasis: d'où viennent les parts des versements ('mine', 'target' ou 'today') } ; mix null sans actif détenu.
 * `weight` : part du patrimoine d'aujourd'hui ; `share` : part des versements (les tiennes, réparties en proportion ;
 * sinon ta cible si elle fait 100 % ; sinon comme aujourd'hui) ; `rate` : rendement net de frais en % par an.
 */
export function assetMix(rows, shares = null, split = null) {
  const held = rows.reduce((sum, row) => sum + row.amount, 0)
  if (!(held > 0)) return { mix: null, mixBasis: 'today' }
  const mixBasis = sumOf(split) > 0 ? 'mine' : Math.abs(sumOf(shares) - 100) < 0.01 ? 'target' : 'today'
  const share = (row) => {
    if (mixBasis === 'today') return row.amount / held
    const chosen = mixBasis === 'mine' ? split : shares
    return (Number(chosen[row.key]) || 0) / sumOf(chosen)
  }
  const mix = rows.map((row) => ({ key: row.key, label: row.label, amount: row.amount, weight: row.amount / held, share: share(row), rate: row.net }))
  return { mix: mix.filter((bucket) => bucket.weight > 0 || bucket.share > 0), mixBasis }
}

/**
 * Lecture des tables (null si absentes) ; `usage` : sous-types d'usage choisis, `today` : AAAA-MM-JJ.
 * Renvoie { positions: { assets, debt, date } de ton patrimoine financier | null, from: date des positions, start:
 * patrimoine financier net | null, average: versement moyen | null, goal: { iso, amount } | null, rate: rendement moyen
 * net de frais | null, mix, mixBasis (assetMix) }. `market` : tes hypothèses (lib/market.js) ; `target` : ta cible (lib/modelTarget.js). Chaque actif
 * des positions porte ses hypothèses (`assumption`), pour Monte Carlo.
 */
export function readPlanSheet({ portfolio = null, inout = null, history = null, usage = [], market = {}, target = null, today }) {
  const positions = portfolio ? attempt(() => readPortfolio(withoutUsage(portfolio, usage))) : null
  // Sans aucune ligne financière, la date reste celle des positions
  const from = positions?.date || attempt(() => readPortfolio(portfolio).date) || today
  // Les actifs détenus, plus ceux que ta cible ou tes versements prévoient sans que tu les aies encore
  const planned = target?.basis === 'types' ? { ...target.types, ...target.split } : (target?.split ?? {})
  const extra = Object.keys(planned).filter((key) => planned[key] > 0)
  const rows = portfolio ? (attempt(() => marketRows(withoutUsage(portfolio, usage), market, extra)) ?? []) : []
  const net = Object.fromEntries(rows.map((row) => [row.key, row.net]))
  const assets = positions?.assets.map((asset) => {
    const a = assumptionFor(asset.name)
    return asset.name in net ? { ...asset, assumption: { ...a, mu: net[asset.name] / 100, fees: false, market: true } } : asset
  })
  const shares = target?.basis === 'types' ? financialShares(target, Object.fromEntries(rows.map((row) => [row.key, row.amount]))) : null
  return {
    rate: averageNet(rows, shares),
    ...assetMix(rows, shares, target?.split),
    positions: positions ? { ...positions, assets, date: from } : null,
    from,
    start: positions ? positions.assets.reduce((sum, asset) => sum + asset.amount, 0) - positions.debt : null,
    average: inout ? attempt(() => averageContribution(inout, today)) : null,
    goal: history ? (attempt(() => readGoals(history, from)[0]) ?? null) : null,
  }
}
