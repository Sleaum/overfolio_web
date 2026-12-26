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
  cible: names('projection', 'risk', 'fire', 'snapshot'),
  'plan-start': names('yourPlan', 'projection', 'risk', 'fire'),
  'plan-monthly': names('yourPlan', 'projection', 'fire', 'annualReview'),
  'plan-date': names('yourPlan', 'projection', 'fire', 'flow', 'annualReview'),
  'plan-amount': names('projection', 'flow', 'annualReview'),
  'plan-rate': names('yourPlan', 'compound', 'fire'),
  'plan-inflation': names('yourPlan', 'projection', 'fire', 'estate', 'flow', 'annualReview'),
  'sim-frais': names('monteCarlo', 'fire', 'annualReview'),
  'plan-source': names('projection', 'risk', 'fire'),
  'cible-monthlyEnd': names('yourPlan', 'compound'),
  'sim-hausse': names('monteCarlo', 'fire', 'annualReview'),
  'sim-pret': names('monteCarlo', 'fire', 'annualReview'),
  'cible-withdrawal': names('yourPlan', 'compound'),
  'cible-withdrawalStart': names('yourPlan', 'compound'),
  'cible-withdrawalGrowth': names('yourPlan', 'compound'),
  'fire-depenses': names('fire', 'estate'),
  'plan-withdrawalRate': names('fire'),
  'sim-duree': names('fire'),
  'fire-naissance': names('fire', 'estate'),
  'fire-retraite': names('fire'),
  'fire-pension': names('fire'),
  'fire-temps-partiel': names('fire'),
}

export const requestedGroup = ref(null)

export function openPlanGroup(key) {
  requestedGroup.value = key
}
