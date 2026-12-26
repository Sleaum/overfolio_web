// Ton plan à rendement constant (intérêts composés) : versements, retraits et horizon pour lib/target.js (projectTotals,
// targetAmounts). Versement, inflation, date : ton plan (composables/usePlan.js) ; rendement et répartition : tes actifs
// (lib/planSheet.js, assetMix) ; dépenses (useExpenses.js), pension et année de naissance (lib/fireSettings.js) ; fin
// des versements et début des retraits : gardés avec ta cible (lib/modelTarget.js). En monnaie d'aujourd'hui, tout
// avance au rendement réel ; en monnaie courante, au rendement affiché, et les montants suivent l'inflation (planUnit).
//
//   const { year, flows, span, amounts, dates, retired, need } = usePlanFlows()
//   year      année du plan (dans 15 ans si sa date est hors d'atteinte)
//   flows     { monthly, monthlyEnd, rate, indexation, mix, withdrawal, withdrawalStart, withdrawalGrowth, indexed,
//               pension, pensionStart }
//   span      { fromYear, toYear, start, end }
//   dates     { monthlyEnd, withdrawalStart, lastAge, lastYear } (lib/lifePlan.js)
//   retired   { age, year, monthly } : ta retraite
//   need      dépenses par an, en monnaie d'aujourd'hui (0 : inconnues, rien n'est retiré)
//   amounts(montants)   montants par catégorie, ramenés au départ du plan si tu l'as changé

import { computed } from 'vue'
import { addMonths } from '../lib/dates.js'
import { realRate } from '../lib/fire.js'
import { fireSettings } from '../lib/fireSettings.js'
import { lifeDates, retirement } from '../lib/lifePlan.js'
import { modelTarget } from '../lib/modelTarget.js'
import { PLAN_DEFAULTS, planUnit } from '../lib/plan.js'
import { useExpenses } from './useExpenses.js'
import { usePlan } from './usePlan.js'

const thisYear = Number(new Date().toISOString().slice(0, 4))

export function usePlanFlows() {
  const { sheet, current } = usePlan()
  const { expenses } = useExpenses()

  const end = computed(() => current.value.date ?? addMonths(sheet.value.from, PLAN_DEFAULTS.years * 12))
  const year = computed(() => Number(end.value.slice(0, 4)))
  const span = computed(() => ({ fromYear: thisYear, toYear: year.value, start: sheet.value.from, end: end.value }))

  const retired = computed(() => retirement(fireSettings.value))
  const dates = computed(() => lifeDates({ target: modelTarget.value, planYear: year.value, birthYear: fireSettings.value.birthYear ?? null, thisYear }))
  const need = computed(() => Math.max(0, expenses.value.value ?? 0))

  const flows = computed(() => {
    const { monthly, rate, real, inflation } = current.value
    const inReal = planUnit.value === 'real'
    const mix = sheet.value.mix?.map((bucket) => ({ weight: bucket.weight, share: bucket.share, rate: inReal ? realRate(bucket.rate, inflation) : bucket.rate }))
    return {
      monthly,
      monthlyEnd: dates.value.monthlyEnd,
      rate: inReal ? real : rate,
      indexation: inReal ? 0 : inflation,
      mix: mix ?? null,
      // Le besoin et la pension sont en monnaie d'aujourd'hui : ils suivent les prix (`indexed`)
      withdrawal: need.value,
      withdrawalStart: dates.value.withdrawalStart,
      withdrawalGrowth: 0,
      indexed: true,
      pension: retired.value.monthly * 12,
      pensionStart: retired.value.year,
    }
  })

  function amounts(byCategory) {
    const total = Object.values(byCategory).reduce((sum, value) => sum + value, 0)
    if (current.value.origin.start !== 'mine' || !(total > 0)) return byCategory
    return Object.fromEntries(Object.entries(byCategory).map(([key, value]) => [key, (value / total) * current.value.start]))
  }

  return { thisYear, year, flows, span, dates, retired, need, amounts }
}
