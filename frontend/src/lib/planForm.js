// Page « Your plan » de la rubrique Plan (views/PlanInputsPage.vue, components/plan/PlanForm.vue) : ses groupes, et le
// groupe qu'une autre page demande à voir (PlanLink.vue, PlanSummary.vue) avant d'y aller.

import { ref } from 'vue'
import { MENU_NAMES } from '../i18n/menu.js'

export const PLAN_INPUTS_PATH = '/plan/your-plan'

/** Les groupes, dans l'ordre de la page et de la synthèse. */
export const PLAN_GROUPS = ['assumptions', 'portfolio', 'savings', 'lifestyle', 'you']

const names = (...keys) => keys.map((key) => MENU_NAMES[key])

/** Pages qui lisent chaque champ (identifiant du champ), de Plan puis de Charts (`yourPlan` : la comparaison en bas de Your plan ; `cible` : la répartition visée) ; à tenir à jour avec leurs calculs. */
export const FIELD_PAGES = {
  cible: names('projection', 'risk', 'snapshot'),
  'plan-start': names('yourPlan', 'projection', 'risk', 'flow', 'annualReview'),
  'plan-monthly': names('yourPlan', 'projection', 'flow', 'annualReview'),
  market: names('yourPlan', 'projection', 'flow', 'annualReview'),
  'plan-inflation': names('yourPlan', 'projection', 'flow', 'annualReview'),
  'plan-source': names('projection', 'risk'),
  'cible-monthlyEnd': names('yourPlan', 'projection', 'flow', 'annualReview'),
  'sim-hausse': names('monteCarlo', 'annualReview'),
  'sim-pret': names('monteCarlo', 'annualReview'),
  'cible-withdrawalStart': names('yourPlan', 'projection', 'flow', 'annualReview'),
  'cible-lastAge': names('yourPlan'),
  'fire-depenses': names('yourPlan', 'projection', 'flow', 'annualReview'),
  'plan-withdrawalRate': names('yourPlan'),
  'fire-naissance': names('yourPlan', 'projection', 'flow', 'annualReview'),
  split: names('yourPlan', 'projection', 'flow', 'annualReview'),
  pensions: names('yourPlan', 'projection', 'flow', 'annualReview'),
}

export const requestedGroup = ref(null)

export function openPlanGroup(key) {
  requestedGroup.value = key
}
