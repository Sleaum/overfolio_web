// Ton plan à rendement constant (intérêts composés) : versements, retraits et horizon pour lib/target.js (projectTotals,
// targetAmounts, buildPlan). Versement, rendement, inflation, date : ton plan (composables/usePlan.js) ; fin des versements
// et retraits d'ici là : réglages gardés avec ta cible (lib/modelTarget.js). En monnaie d'aujourd'hui, tout avance au
// rendement réel ; en monnaie courante, au rendement affiché, et le versement suit l'inflation (lib/plan.js, planUnit).
//
//   const { year, flows, span, amounts } = useCompound()
//   year      année du plan (dans 15 ans si sa date est hors d'atteinte)
//   flows     { monthly, monthlyEnd, rate, indexation, withdrawal, withdrawalStart, withdrawalGrowth }
//   span      { fromYear, toYear, start, end }
//   amounts(montants)   montants par catégorie, ramenés au départ du plan si tu l'as changé

import { computed } from 'vue'
import { addMonths } from '../lib/dates.js'
import { realRate } from '../lib/fire.js'
import { modelTarget } from '../lib/modelTarget.js'
import { PLAN_DEFAULTS, planUnit } from '../lib/plan.js'
import { usePlan } from './usePlan.js'

const thisYear = Number(new Date().toISOString().slice(0, 4))

export function useCompound() {
  const { sheet, current } = usePlan()

  const end = computed(() => current.value.date ?? addMonths(sheet.value.from, PLAN_DEFAULTS.years * 12))
  const year = computed(() => Number(end.value.slice(0, 4)))
  const span = computed(() => ({ fromYear: thisYear, toYear: year.value, start: sheet.value.from, end: end.value }))

  const flows = computed(() => {
    const { monthly, rate, real, inflation } = current.value
    const inReal = planUnit.value === 'real'
    const { monthlyEnd, withdrawal, withdrawalStart, withdrawalGrowth } = modelTarget.value
    // Vide : le retrait suit l'inflation, son pouvoir d'achat ne change pas
    const growth = withdrawalGrowth ?? inflation
    const firstYear = withdrawalStart ?? thisYear + 1
    return {
      monthly: Math.max(0, monthly),
      monthlyEnd,
      rate: inReal ? real : rate,
      indexation: inReal ? 0 : inflation,
      withdrawal: (withdrawal ?? 0) * (inReal ? 1 : (1 + inflation / 100) ** Math.max(0, firstYear - thisYear)),
      withdrawalStart,
      withdrawalGrowth: inReal ? realRate(growth, inflation) : growth,
    }
  })

  function amounts(byCategory) {
    const total = Object.values(byCategory).reduce((sum, value) => sum + value, 0)
    if (current.value.origin.start !== 'mine' || !(total > 0)) return byCategory
    return Object.fromEntries(Object.entries(byCategory).map(([key, value]) => [key, (value / total) * current.value.start]))
  }

  return { thisYear, year, flows, span, amounts }
}
