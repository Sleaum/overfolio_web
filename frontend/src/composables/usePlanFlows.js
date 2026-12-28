// Ton plan à rendement constant (intérêts composés) : versements, retraits et horizon pour lib/target.js (projectTotals,
// targetAmounts). Versement, inflation, date : ton plan (composables/usePlan.js) ; rendement et répartition : tes actifs
// (lib/planSheet.js, assetMix) ; dépenses (useExpenses.js), pension et année de naissance (lib/fireSettings.js) ; fin
// des versements et début des retraits : gardés avec ta cible (lib/modelTarget.js). En monnaie d'aujourd'hui, tout
// avance au rendement réel ; en monnaie courante, au rendement affiché, et les montants suivent l'inflation (planUnit).
//
//   const { year, flows, span, lifeSpan, lifePath, amounts, dates, retired, need } = usePlanFlows()
//   year      première année de la phase Consommation
//   flows     { monthly, monthlyGrowth, monthlyEnd, rate, indexation, mix, withdrawal, withdrawalStart, withdrawalGrowth, indexed,
//               pension, pensionStart }
//   span      { fromYear, toYear, start, end }
//   lifeSpan  la même, jusqu'à la fin du plan (le décès estimé)
//   lifePath  ton patrimoine année par année jusque-là (projectTotals) : Your plan et Estate
//   dates     { monthlyEnd, withdrawalStart, consumption, lastAge, lastYear } (lib/lifePlan.js)
//   retired   { age, year, monthly } : ta retraite
//   need      dépenses par an, en monnaie d'aujourd'hui (0 : inconnues, rien n'est retiré)
//   amounts(montants)   montants par catégorie, ramenés au départ du plan si tu l'as changé

import { computed } from 'vue'
import { realRate } from '../lib/fire.js'
import { planUnit } from '../lib/plan.js'
import { projectTotals } from '../lib/target.js'
import { usePlan } from './usePlan.js'

const thisYear = Number(new Date().toISOString().slice(0, 4))

export function usePlanFlows() {
  const { sheet, current } = usePlan()

  // L'objectif : le 1er janvier de la première année de consommation, donc la fin de l'année d'avant
  const year = computed(() => current.value.dates.consumption)
  const span = computed(() => ({ fromYear: thisYear, toYear: year.value - 1, start: sheet.value.from, end: `${year.value - 1}-12-31` }))

  const retired = computed(() => current.value.retired)
  const dates = computed(() => current.value.dates)
  const need = computed(() => current.value.need)

  const flows = computed(() => {
    const { monthly, monthlyGrowth, rate, real, inflation } = current.value
    const inReal = planUnit.value === 'real'
    const mix = sheet.value.mix?.map((bucket) => ({ weight: bucket.weight, share: bucket.share, rate: inReal ? realRate(bucket.rate, inflation) : bucket.rate }))
    return {
      monthly,
      monthlyGrowth,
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

  const lifeSpan = computed(() => ({ fromYear: thisYear, toYear: dates.value.lastYear, start: sheet.value.from, end: `${dates.value.lastYear}-12-31` }))
  const lifePath = computed(() => projectTotals({ today: current.value.start ?? 0, ...flows.value, ...lifeSpan.value }))

  function amounts(byCategory) {
    const total = Object.values(byCategory).reduce((sum, value) => sum + value, 0)
    if (current.value.origin.start !== 'mine' || !(total > 0)) return byCategory
    return Object.fromEntries(Object.entries(byCategory).map(([key, value]) => [key, (value / total) * current.value.start]))
  }

  return { thisYear, year, flows, span, lifeSpan, lifePath, dates, retired, need, amounts }
}
