// Ton plan dans une rubrique : lu une fois par le layout (createPlan, qui le donne à ses pages), puis par le bandeau
// « Ton plan » (components/plan/PlanForm.vue) et par chaque page (usePlan). Calculs : lib/plan.js ; feuille : lib/planSheet.js.
//
// Une page suit toujours le plan. Un essai (`setTrial`) change une ou plusieurs valeurs pour la seule page `scope`, sans
// rien enregistrer : on le garde (`keepTrial` : il devient le plan, partout) ou on revient au plan (`dropTrial`). Les
// essais vivent le temps de la visite.
//
//   const plan = createPlan(() => route.meta.page)   // dans le layout, une fois
//   const plan = usePlan()                           // dans ses pages
//   plan.current   plan en vigueur sur la page (essai compris) ; plan.base : le plan gardé, sans l'essai
//   plan.ready     tables lues (ou en erreur) ; plan.portfolio : table portfolio (useTable)
//   plan.set(champ, valeur)        change le plan ; valeur null : champ vidé (calculé, ou valeur proposée)
//   plan.setTrial(champ, valeur)   change l'essai de la page

import { computed, inject, provide, reactive, watch } from 'vue'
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

/** Essais en cours, une entrée par page : { projection: { monthly: 1200 }, … }. Gardés le temps de la visite. */
const trials = reactive({})
// Leurs montants sont dans la devise d'affichage : ils ne survivent pas à un changement de devise
watch(displayCurrency, () => {
  for (const key of Object.keys(trials)) delete trials[key]
})

const settled = (table) => Boolean(table.data.value || table.error.value)

/** `scope` : fonction qui donne la page en cours (un essai ne vaut que pour elle). */
export function createPlan(scope = () => 'page') {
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

  const page = computed(() => scope() ?? 'page')
  const trial = computed(() => trials[page.value] ?? null)
  const trialGoal = computed(() => (trial.value ? mergeGoal(profileGoal.value, trial.value, displayCurrency.value) : profileGoal.value))
  const base = computed(() => resolve(profileGoal.value))
  const current = computed(() => (trial.value ? resolve(trialGoal.value) : base.value))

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

  const set = (key, value) => savePatch(planPatch(profileGoal.value, base.value, key, value))
  /** Revient à ce que ta feuille propose pour ce champ : la moyenne de tes versements, ton patrimoine financier net. */
  const followSheet = (key) => savePatch({ [key]: null, ...(base.value.solved === key ? { solve: null } : {}) })

  function setTrial(key, value) {
    trials[page.value] = { ...(trials[page.value] ?? {}), ...planPatch(trialGoal.value, current.value, key, value) }
  }
  function dropTrial() {
    delete trials[page.value]
  }
  async function keepTrial() {
    const kept = await savePatch(trials[page.value] ?? {})
    if (kept) dropTrial()
    return kept
  }

  const plan = { ready, portfolio, inout, history, budget, sheet, page, base, current, trial, set, followSheet, setTrial, dropTrial, keepTrial, error: goalSetting.error }
  provide(PLAN_KEY, plan)
  return plan
}

/** Plan de la rubrique en cours, donné par son layout. */
export function usePlan() {
  const plan = inject(PLAN_KEY, null)
  if (!plan) throw new Error('usePlan : aucun plan (createPlan) dans le layout de cette page')
  return plan
}
