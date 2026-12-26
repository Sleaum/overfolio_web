// Une ligne par groupe de « Your plan » : les valeurs en vigueur, pour la synthèse sous le menu (PlanSummary.vue) et le
// PDF du site (PlanPrint.vue). `rows` : une valeur par ligne (`note` : calculée ; `changed` : à l'essai). Montants avec
// formatAmount (Privacy).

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

export function usePlanSummary() {
  const { t } = useI18n()
  const { base, current, trial } = usePlan()
  const { expenses } = useExpenses()

  return computed(() => {
    const plan = current.value
    const solved = (key) => (plan.solved === key && !plan.unreachable ? t('planBar.solved') : '')
    const changed = (key) => Boolean(trial.value) && plan[key] !== base.value[key]
    /** Une ligne : libellé, valeur ; `key` d'une valeur du plan pour la signaler calculée ou à l'essai. */
    const row = (label, value, key = '') => ({ label: t(`planBar.short.${label}`), value, note: key ? solved(key) : '', changed: key ? changed(key) : false, key: label })
    const withdrawal = modelTarget.value.withdrawal
    const { birthYear, pensionAge } = fireSettings.value
    const rows = {
      goal: [
        row('amount', formatAmount(plan.amount), 'amount'),
        row('date', plan.date ? formatMonthYear(plan.date) : t('planBar.unreachable'), 'date'),
        row('monthly', formatAmount(plan.monthly), 'monthly'),
        row('start', formatAmount(plan.start), 'start'),
      ],
      assumptions: [row('rate', `${formatDecimal(plan.rate)} %`, 'rate'), row('inflation', `${formatDecimal(plan.inflation)} %`, 'inflation')],
      portfolio: [row('source', sourceName(plan.source), 'source')],
      savings: [row('withdrawal', withdrawal > 0 ? formatAmount(withdrawal) : '–')],
      lifestyle: [
        row('expenses', expenses.value.value > 0 ? formatAmount(expenses.value.value) : '–'),
        row('withdrawalRate', `${formatDecimal(plan.withdrawalRate)} %`, 'withdrawalRate'),
      ],
      you: [row('birthYear', birthYear ? String(birthYear) : '–'), row('pensionAge', String(pensionAge ?? FIRE_DEFAULTS.pensionAge))],
    }
    return PLAN_GROUPS.map((key) => ({
      key,
      title: t(`planBar.groups.${key}`),
      rows: rows[key],
      text: rows[key].map((item) => `${item.label} ${item.value}`).join(' · '),
    }))
  })
}
