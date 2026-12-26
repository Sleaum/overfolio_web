// Une ligne par groupe de « Your plan » : les valeurs en vigueur, pour la synthèse sous le menu (PlanSummary.vue) et le
// PDF du site (PlanPrint.vue). `changed` : le groupe a une valeur d'essai. Montants avec formatAmount (Privacy).

import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatAmount, formatDecimal, formatMonthYear } from '../lib/format.js'
import { FIRE_DEFAULTS } from '../lib/fire.js'
import { fireSettings } from '../lib/fireSettings.js'
import { modelTarget } from '../lib/modelTarget.js'
import { PLAN_GROUPS } from '../lib/planForm.js'
import { useExpenses } from './useExpenses.js'
import { usePlan } from './usePlan.js'
import { sourceName } from './useTestedPortfolio.js'

/** Valeurs du plan de chaque groupe. */
const PLAN_KEYS = {
  goal: ['amount', 'date', 'monthly', 'start'],
  assumptions: ['rate', 'inflation'],
  portfolio: ['source'],
  savings: [],
  lifestyle: ['withdrawalRate'],
  you: [],
}

export function usePlanSummary() {
  const { t } = useI18n()
  const { base, current, trial } = usePlan()
  const { expenses } = useExpenses()

  return computed(() => {
    const plan = current.value
    const solved = (key, text) => (plan.solved === key && !plan.unreachable ? `${text} (${t('planBar.solved')})` : text)
    const withdrawal = modelTarget.value.withdrawal
    const text = {
      goal: [
        solved('amount', formatAmount(plan.amount)),
        solved('date', plan.date ? formatMonthYear(plan.date) : t('planBar.unreachable')),
        solved('monthly', t('planBar.perMonth', { amount: formatAmount(plan.monthly) })),
        t('planBar.start', { amount: formatAmount(plan.start) }),
      ],
      assumptions: [t('planBar.rate', { rate: formatDecimal(plan.rate) }), t('planBar.inflation', { rate: formatDecimal(plan.inflation) })],
      portfolio: [sourceName(plan.source)],
      savings: [withdrawal > 0 ? t('planBar.withdrawing', { amount: formatAmount(withdrawal) }) : t('planBar.noWithdrawal')],
      lifestyle: [
        ...(expenses.value.value > 0 ? [t('planBar.perYear', { amount: formatAmount(expenses.value.value) })] : []),
        t('planBar.withdrawal', { rate: formatDecimal(plan.withdrawalRate) }),
      ],
      you: fireSettings.value.birthYear
        ? [t('planBar.born', { year: fireSettings.value.birthYear }), t('planBar.retireAt', { age: fireSettings.value.pensionAge ?? FIRE_DEFAULTS.pensionAge })]
        : [t('planBar.toComplete')],
    }
    return PLAN_GROUPS.map((key) => ({
      key,
      title: t(`planBar.groups.${key}`),
      text: text[key].join(' · '),
      changed: Boolean(trial.value) && PLAN_KEYS[key].some((field) => plan[field] !== base.value[field]),
    }))
  })
}
