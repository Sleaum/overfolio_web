// Calcul de la simulation hors du fil principal : la page reste fluide pendant les 5 000 tirages.
// Deux calculs : l'éventail du patrimoine (kind 'fan', simulate) et la phase de retrait après l'objectif
// (kind 'withdrawals' : simulateWithdrawals et le taux sûr, lib/withdrawals.js), et la comparaison des méthodes de
// Projection (kind 'compare', lib/projectionCompare.js). Chaque réponse rappelle son `kind`.
import { compareMethods } from './projectionCompare.js'
import { simulate } from './simulation.js'
import { WITHDRAWAL_RUNS, safeWithdrawalRate, simulateWithdrawals } from './withdrawals.js'

self.onmessage = (event) => {
  const { id, kind = 'fan', params, retirement } = event.data
  try {
    if (kind === 'compare') {
      self.postMessage({ id, kind, result: compareMethods(params) })
      return
    }
    if (kind === 'withdrawals') {
      const result = simulateWithdrawals({ ...params, runs: WITHDRAWAL_RUNS }, retirement)
      const safe = safeWithdrawalRate(params, { years: retirement.years })
      self.postMessage({ id, kind, result: { ...result, safe } })
      return
    }
    const result = simulate(params)
    self.postMessage({ id, kind, result: { years: result.years, goalChance: result.goalChance, ruin: result.ruin, runs: result.runs } })
  } catch (error) {
    self.postMessage({ id, kind, error: error?.message ?? String(error) })
  }
}
