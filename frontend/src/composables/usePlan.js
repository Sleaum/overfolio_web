// Ton plan dans une rubrique : lu une fois par le layout (createPlan, qui le donne à ses pages), puis par le bandeau
// « Ton plan » (components/plan/PlanForm.vue) et par chaque page (usePlan). Calculs : lib/plan.js ; feuille : lib/planSheet.js.
//
// Chaque changement est enregistré aussitôt et s'annule (lib/planHistory.js, components/plan/PlanUndo.vue).
//
//   const plan = createPlan()       // dans le layout, une fois
//   const plan = usePlan()          // dans ses pages
//   plan.current   le plan en vigueur
//   plan.ready     tables lues (ou en erreur) ; plan.portfolio : table portfolio (useTable)
//   plan.set(champ, valeur)        change le plan ; valeur null : champ vidé (calculé, ou valeur proposée)

import { computed, inject, provide } from 'vue'
import { displayCurrency } from '../lib/displayCurrency.js'
import { fireSettings, updateFire } from '../lib/fireSettings.js'
import { goalSetting, mergeGoal, profileGoal } from '../lib/goal.js'
import { market } from '../lib/market.js'
import { modelTarget, updateTarget } from '../lib/modelTarget.js'
import { planPatch, resolvePlan } from '../lib/plan.js'
import { legacyPlan } from '../lib/planLegacy.js'
import { readPlanSheet } from '../lib/planSheet.js'
import { usageSubtypes } from '../lib/usageWealth.js'
import { useTable } from './useTable.js'

const PLAN_KEY = Symbol('plan')

const settled = (table) => Boolean(table.data.value || table.error.value)

export function createPlan() {
  const portfolio = useTable('portfolio')
  const inout = useTable('inout')
  const history = useTable('history')
  const budget = useTable('budget') // facultative : dépenses du mois (useExpenses.js)
  const today = new Date().toISOString().slice(0, 10)

  const sheet = computed(() =>
    readPlanSheet({ portfolio: portfolio.data.value, inout: inout.data.value, history: history.data.value, usage: usageSubtypes.value, market: market.value, target: modelTarget.value, today }),
  )
  const ready = computed(() => settled(portfolio) && settled(inout) && settled(history))
  const resolve = (goal) => resolvePlan({ goal, legacy: legacyPlan(), currency: displayCurrency.value, sheet: sheet.value, from: sheet.value.from })

  const current = computed(() => resolve(profileGoal.value))

  /** Enregistre le plan `goal`. Les anciennes valeurs d'une seule page qu'il remplace (`keys`) ne reviendront plus. */
  function save(goal, keys) {
    const saves = [goalSetting.set(goal)]
    const fire = keys.filter((key) => ['inflation', 'withdrawalRate'].includes(key) && fireSettings.value[key] !== undefined)
    if (fire.length) saves.push(updateFire(Object.fromEntries(fire.map((key) => [key, null]))))
    const old = { inflation: 'usageInflation', monthly: 'monthly' }
    const target = keys.map((key) => old[key]).filter((key) => key && modelTarget.value[key] !== null)
    if (target.length) saves.push(updateTarget(Object.fromEntries(target.map((key) => [key, null]))))
    return Promise.all(saves).then((results) => results.every(Boolean))
  }
  const savePatch = (patch) => save(mergeGoal(profileGoal.value, patch, displayCurrency.value), Object.keys(patch))

  const set = (key, value) => savePatch(planPatch(profileGoal.value, current.value, key, value))
  /** Revient à ce que ta feuille propose pour ce champ : la moyenne de tes versements, ton patrimoine financier net. */
  const followSheet = (key) => savePatch({ [key]: null, ...(current.value.solved === key ? { solve: null } : {}) })

  const plan = { ready, portfolio, inout, history, budget, sheet, current, set, followSheet, error: goalSetting.error }
  provide(PLAN_KEY, plan)
  return plan
}

/** Plan de la rubrique en cours, donné par son layout. */
export function usePlan() {
  const plan = inject(PLAN_KEY, null)
  if (!plan) throw new Error('usePlan : aucun plan (createPlan) dans le layout de cette page')
  return plan
}
