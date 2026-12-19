// Ton objectif, un seul pour tout le site : montant visé, date, versement mensuel, rendement moyen (en % par an), et la
// devise de ses montants. Gardé sur le profil (goal, PUT /api/profile/) : retrouvé sur tous tes appareils.
// Proposé par Monte Carlo, Scenarios, Bootstrap, Regimes et Macro factors (composables/useProjection.js), avant les
// lignes d'objectif de l'onglet history. On le garde avec « Garder comme ton objectif » sur ces pages.
// Fonctions pures testées dans tests/goal.test.js.

import { createProfileSetting } from './profileSetting.js'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const number = (value, low, high) => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high

/** Objectif reçu (profil ou choix) -> objectif propre ({} = aucun), ou null s'il n'est pas valable. */
export function cleanGoal(raw) {
  if (raw === null || raw === undefined) return {}
  if (typeof raw !== 'object' || Array.isArray(raw)) return null
  const goal = {}
  for (const [key, low, high] of [
    ['amount', 0, 1e11],
    ['monthly', -1e9, 1e9],
    ['rate', -20, 50],
  ]) {
    if (raw[key] === null || raw[key] === undefined) continue
    if (!number(raw[key], low, high)) return null
    goal[key] = raw[key]
  }
  if (raw.date !== null && raw.date !== undefined) {
    if (typeof raw.date !== 'string' || !ISO_DATE.test(raw.date)) return null
    goal.date = raw.date
  }
  if (raw.currency) {
    if (typeof raw.currency !== 'string') return null
    goal.currency = raw.currency.toUpperCase()
  }
  return goal
}

export const goalSetting = createProfileSetting({ field: 'goal', default: () => ({}), validate: cleanGoal })

/** Ton objectif (réactif) : {} sans objectif. */
export const profileGoal = goalSetting.value

/**
 * Ce qui est utilisable de l'objectif `goal` dans la devise d'affichage `currency` : { amount, iso, monthly, rate },
 * null pour ce qui manque. Montant et versement seulement dans la devise où ils ont été gardés.
 */
export function goalFor(goal, currency) {
  const sameCurrency = !goal?.currency || goal.currency === currency
  return {
    amount: sameCurrency && goal?.amount > 0 ? goal.amount : null,
    iso: goal?.date ?? null,
    monthly: sameCurrency && Number.isFinite(goal?.monthly) ? goal.monthly : null,
    rate: Number.isFinite(goal?.rate) ? goal.rate : null,
  }
}

/**
 * Valeurs proposées par les pages de Simulation : d'abord ton objectif, puis la prochaine ligne d'objectif de history,
 * sinon le double du départ dans 15 ans ; versement : celui de ton objectif, puis la moyenne de inout.
 * `from` : date de départ (AAAA-MM-JJ) ; une date d'objectif passée n'est pas reprise.
 * Renvoie { goalAmount, goalDate, contribution, source: { goal: 'profile'|'history'|'default', contribution:
 * 'profile'|'inout'|'manual' } }.
 */
export function proposedGoal({ goal = {}, currency = 'EUR', historyGoal = null, average = null, start = 0, from, fallbackDate }) {
  const mine = goalFor(goal, currency)
  const futureDate = mine.iso && mine.iso > from ? mine.iso : null
  const fromProfile = mine.amount !== null || futureDate !== null
  const source = {
    goal: fromProfile ? 'profile' : historyGoal ? 'history' : 'default',
    contribution: mine.monthly !== null ? 'profile' : average !== null ? 'inout' : 'manual',
  }
  return {
    goalAmount: Math.round(mine.amount ?? historyGoal?.amount ?? Math.max(start * 2, 100_000)),
    goalDate: futureDate ?? historyGoal?.iso ?? fallbackDate,
    contribution: Math.round(mine.monthly ?? average ?? 0),
    source,
  }
}

/**
 * Change une partie de ton objectif (`patch` : amount, date, monthly, rate), par exemple depuis Models > Target.
 * Un montant ou un versement donné dans une autre devise que celle de l'objectif remplace la devise, et l'autre
 * montant, gardé dans l'ancienne devise, est retiré (pas de mélange de devises).
 */
export function updateGoal(patch, currency) {
  const current = { ...profileGoal.value }
  const money = 'amount' in patch || 'monthly' in patch
  if (money && current.currency && current.currency !== currency) {
    if (!('amount' in patch)) delete current.amount
    if (!('monthly' in patch)) delete current.monthly
  }
  const next = { ...current, ...patch }
  if (money) next.currency = currency
  for (const key of Object.keys(next)) if (next[key] === null) delete next[key]
  return goalSetting.set(next)
}

/** Garde `values` ({ amount, date, monthly } dans la devise `currency`) comme ton objectif ; le rendement reste. */
export const saveGoal = ({ amount, date, monthly }, currency) =>
  goalSetting.set({ ...profileGoal.value, amount: Number(amount) || 0, date, monthly: Number(monthly) || 0, currency })
