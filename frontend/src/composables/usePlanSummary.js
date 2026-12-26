// Une ligne par groupe de « Ton plan » (components/plan/PlanForm.vue) : les valeurs en vigueur, montrées groupe replié et
// dans le PDF du site. `changed` : le groupe a une valeur d'essai sur cette page. Montants avec formatAmount (Privacy).

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatAmount, formatDecimal, formatMonthYear } from '../lib/format.js'
import { FIRE_DEFAULTS } from '../lib/fire.js'
import { fireSettings } from '../lib/fireSettings.js'
import { PLAN_GROUPS } from '../lib/planForm.js'
import { useExpenses } from './useExpenses.js'
import { usePlan } from './usePlan.js'
import { sourceName } from './useTestedPortfolio.js'

/** Valeurs du plan de chaque groupe. */
const PLAN_KEYS = {
  goal: ['amount', 'date'],
  savings: ['start', 'monthly'],
  lifestyle: ['withdrawalRate'],
  assumptions: ['rate', 'inflation'],
  you: [],
  portfolio: ['source'],
}

export function usePlanSummary() {
  const { t } = useI18n()
  const { base, current, trial } = usePlan()
  const { expenses } = useExpenses()

  return computed(() => {
    const plan = current.value
    const text = {
      goal: [formatAmount(plan.amount), plan.date ? formatMonthYear(plan.date) : t('planBar.unreachable')],
      savings: [t('planBar.perMonth', { amount: formatAmount(plan.monthly) }), t('planBar.start', { amount: formatAmount(plan.start) })],
      lifestyle: [
        ...(expenses.value.value > 0 ? [t('planBar.perYear', { amount: formatAmount(expenses.value.value) })] : []),
        t('planBar.withdrawal', { rate: formatDecimal(plan.withdrawalRate) }),
      ],
      assumptions: [t('planBar.rate', { rate: formatDecimal(plan.rate) }), t('planBar.inflation', { rate: formatDecimal(plan.inflation) })],
      you: fireSettings.value.birthYear
        ? [t('planBar.born', { year: fireSettings.value.birthYear }), t('planBar.retireAt', { age: fireSettings.value.pensionAge ?? FIRE_DEFAULTS.pensionAge })]
        : [t('planBar.toComplete')],
      portfolio: [sourceName(plan.source)],
    }
    return PLAN_GROUPS.map((key) => ({
      key,
      title: t(`planBar.groups.${key}`),
      text: text[key].join(' · '),
      changed: Boolean(trial.value) && PLAN_KEYS[key].some((field) => plan[field] !== base.value[field]),
    }))
  })
}
