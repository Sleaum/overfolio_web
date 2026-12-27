// Ton plan tel qu'il est gardé sur ton compte (profil `goal`, PUT /api/profile/) : montant visé (en monnaie
// d'aujourd'hui), date, versement mensuel, rendement moyen, inflation, taux de retrait, patrimoine de départ, portefeuille
// testé, et la devise de ses montants. Un seul pour tout le site, retrouvé sur tous tes appareils.
// Ce module lit et enregistre ; lib/plan.js y ajoute ta feuille et les valeurs par défaut, et calcule le champ laissé vide ;
// composables/usePlan.js le donne aux pages. Fonctions pures testées dans tests/goal.test.js.

import { recordChange } from './planHistory.js'
import { createProfileSetting } from './profileSetting.js'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const number = (value, low, high) => typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high

/** Bornes de chaque nombre du plan (les mêmes que GOAL_NUMBERS côté serveur). */
export const GOAL_LIMITS = {
  amount: { min: 0, max: 1e11 },
  monthly: { min: -1e9, max: 1e9 },
  rate: { min: -20, max: 50 },
  inflation: { min: -5, max: 20 },
  withdrawalRate: { min: 1, max: 10 },
  start: { min: 0, max: 1e11 },
}

/** Montants du plan : dans la devise où ils ont été gardés (`currency`). */
const MONEY = ['amount', 'monthly', 'start']

/** Ce que le site sait calculer à partir du reste, quand tu le laisses vide. */
export const SOLVABLE = ['amount', 'date', 'monthly']

/** Portefeuille testé : ta répartition d'aujourd'hui, ta cible, ou un portefeuille modèle. */
const SOURCE = /^(today|target|model:[A-Za-z0-9_-]{1,40})$/

/** Plan reçu (profil ou choix) -> plan propre ({} = rien de réglé), ou null s'il n'est pas valable. */
export function cleanGoal(raw) {
  if (raw === null || raw === undefined) return {}
  if (typeof raw !== 'object' || Array.isArray(raw)) return null
  const goal = {}
  const has = (key) => raw[key] !== null && raw[key] !== undefined
  for (const [key, { min, max }] of Object.entries(GOAL_LIMITS)) {
    if (!has(key)) continue
    if (!number(raw[key], min, max)) return null
    goal[key] = raw[key]
  }
  if (has('date')) {
    if (typeof raw.date !== 'string' || !ISO_DATE.test(raw.date)) return null
    goal.date = raw.date
  }
  if (has('source')) {
    if (typeof raw.source !== 'string' || !SOURCE.test(raw.source)) return null
    goal.source = raw.source
  }
  if (has('solve')) {
    if (!SOLVABLE.includes(raw.solve)) return null
    goal.solve = raw.solve
  }
  if (raw.currency) {
    if (typeof raw.currency !== 'string') return null
    goal.currency = raw.currency.toUpperCase()
  }
  return goal
}

export const goalSetting = createProfileSetting({ field: 'goal', default: () => ({}), validate: cleanGoal, record: recordChange })

/** Ton plan, tel que gardé (réactif) : {} si rien n'est réglé. */
export const profileGoal = goalSetting.value

/**
 * Ce qui est utilisable du plan gardé `goal` dans la devise d'affichage `currency` : { amount, iso, monthly, rate, start },
 * null pour ce qui manque. Montants seulement dans la devise où ils ont été gardés.
 */
export function goalFor(goal, currency) {
  const sameCurrency = !goal?.currency || goal.currency === currency
  return {
    amount: sameCurrency && goal?.amount > 0 ? goal.amount : null,
    iso: goal?.date ?? null,
    monthly: sameCurrency && Number.isFinite(goal?.monthly) ? goal.monthly : null,
    rate: Number.isFinite(goal?.rate) ? goal.rate : null,
    start: sameCurrency && Number.isFinite(goal?.start) ? goal.start : null,
  }
}

/**
 * Plan `goal` après avoir changé une partie de ses valeurs (`patch` ; null : retirer). Un montant donné dans une autre
 * devise que celle du plan remplace la devise, et les autres montants, gardés dans l'ancienne, sont retirés (pas de
 * mélange de devises).
 */
export function mergeGoal(goal, patch, currency) {
  const current = { ...goal }
  const money = MONEY.some((key) => key in patch)
  if (money && current.currency && current.currency !== currency) for (const key of MONEY) if (!(key in patch)) delete current[key]
  const next = { ...current, ...patch }
  if (money) next.currency = currency
  for (const key of Object.keys(next)) if (next[key] === null || next[key] === undefined) delete next[key]
  return next
}

/** Change une partie de ton plan (mergeGoal) et l'enregistre sur ton compte. */
export const updateGoal = (patch, currency) => goalSetting.set(mergeGoal(profileGoal.value, patch, currency))
