// Ton plan, prêt pour les méthodes qui projettent ton patrimoine (Scenarios, Bootstrap, Regimes, Macro factors) :
// départ, versement, horizon, objectif et inflation (composables/usePlan.js), et le passage des résultats dans l'unité
// affichée. Les calculs se font en monnaie d'aujourd'hui (lib/projection.js, `inflation`).
//
//   const projection = useProjection()
//   projection.ready       tables lues (ou en erreur)
//   projection.startDate   date des positions
//   projection.months      horizon en mois : jusqu'à la phase Consommation (15 ans si elle a commencé)
//   projection.options     { start, contribution, months, goal, inflation } pour lib/projection.js
//   projection.goal        { amount (dans l'unité affichée), iso, months } ou null
//   projection.show(montant, mois)   montant d'aujourd'hui -> unité affichée à ce mois (lib/plan.js, planUnit)

import { computed } from 'vue'
import { PLAN_DEFAULTS, planSchedule, planUnit, priceLevel } from '../lib/plan.js'
import { usePlan } from './usePlan.js'

export function useProjection() {
  const { ready, sheet, current } = usePlan()

  const startDate = computed(() => sheet.value.from)
  const months = computed(() => (current.value.months > 0 ? current.value.months : PLAN_DEFAULTS.years * 12))
  const show = (amount, month) => (planUnit.value === 'real' ? amount : amount * priceLevel(current.value.inflation, month))

  const target = computed(() => (current.value.months > 0 && current.value.amount > 0 ? current.value.amount : null))
  const goal = computed(() =>
    target.value === null ? null : { amount: show(target.value, current.value.months), iso: current.value.date, months: current.value.months },
  )
  const options = computed(() => ({
    start: current.value.start,
    contribution: planSchedule(current.value.flows), // mois par mois : fin des versements et retraits avant la retraite compris
    months: months.value,
    goal: target.value,
    inflation: current.value.inflation / 100,
  }))

  return { ready, startDate, months, options, goal, show }
}
