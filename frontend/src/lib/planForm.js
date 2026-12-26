// Page « Your plan » de la rubrique Plan (views/PlanInputsPage.vue, components/plan/PlanForm.vue) : ses groupes, et le
// groupe qu'une autre page demande à voir (PlanLink.vue, PlanSummary.vue) avant d'y aller.

import { ref } from 'vue'
import { MENU_NAMES } from '../i18n/menu.js'

export const PLAN_INPUTS_PATH = '/plan/your-plan'

/** Les groupes, dans l'ordre de la page et de la synthèse. */
export const PLAN_GROUPS = ['goal', 'assumptions', 'portfolio', 'savings', 'lifestyle', 'you']

const names = (...keys) => keys.map((key) => MENU_NAMES[key])

/** Pages qui lisent chaque champ (identifiant du champ), de Plan puis de Charts (`yourPlan` : la comparaison en bas de Your plan ; `cible` : la répartition visée) ; à tenir à jour avec leurs calculs. */
export const FIELD_PAGES = {
  cible: names('projection', 'risk', 'snapshot'),
  'plan-start': names('yourPlan', 'projection', 'risk'),
  'plan-monthly': names('yourPlan', 'projection', 'annualReview'),
  'plan-date': names('yourPlan', 'projection', 'flow', 'annualReview'),
  'plan-amount': names('projection', 'flow', 'annualReview'),
  market: names('yourPlan', 'projection', 'annualReview'),
  'plan-inflation': names('yourPlan', 'projection', 'flow', 'annualReview'),
  'plan-source': names('projection', 'risk'),
  'cible-monthlyEnd': names('yourPlan'),
  'sim-hausse': names('monteCarlo', 'annualReview'),
  'sim-pret': names('monteCarlo', 'annualReview'),
  'cible-withdrawalStart': names('yourPlan'),
  'cible-lastAge': names('yourPlan'),
  'fire-depenses': names('yourPlan', 'annualReview'),
  'plan-withdrawalRate': names('yourPlan'),
  'fire-naissance': names('yourPlan'),
  split: names('yourPlan', 'projection', 'annualReview'),
  pensions: names('yourPlan'),
}

export const requestedGroup = ref(null)

export function openPlanGroup(key) {
  requestedGroup.value = key
}
