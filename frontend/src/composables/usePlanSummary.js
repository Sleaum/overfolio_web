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
import { categoryLabel, currentAmounts, financialShares, targetSum } from '../lib/target.js'
import { usageSubtypes, withoutUsage } from '../lib/usageWealth.js'
import { usePlanFlows } from './usePlanFlows.js'
import { useExpenses } from './useExpenses.js'
import { usePlan } from './usePlan.js'
import { sourceName } from './useTestedPortfolio.js'

export function usePlanSummary() {
  const { t } = useI18n()
  const { base, current, trial, portfolio } = usePlan()
  const { expenses } = useExpenses()
  const { dates } = usePlanFlows()

  /** Ta cible : une ligne par catégorie visée, la plus grosse d'abord ; le total s'il n'est pas à 100 %. */
  function targetRows() {
    const { basis } = modelTarget.value
    const held = currentAmounts(withoutUsage(portfolio.data.value, usageSubtypes.value), basis, 'net')
    const shares = Object.entries(financialShares(modelTarget.value, held?.amounts)).filter(([, share]) => share > 0)
    const list = shares
      .sort((a, b) => b[1] - a[1])
      .map(([key, share]) => ({ key, label: categoryLabel(key, basis, held?.names), value: `${formatDecimal(share)} %`, note: '', changed: false }))
    const sum = targetSum(Object.fromEntries(shares))
    if (!list.length) return [{ key: 'none', label: t('planBar.short.allocation'), value: '–', note: '', changed: false }]
    if (Math.abs(sum - 100) >= 0.01) list.push({ key: 'total', label: t('planBar.short.total'), value: `${formatDecimal(sum)} %`, note: '', changed: false })
    return list
  }

  return computed(() => {
    const plan = current.value
    const solved = (key) => (plan.solved === key && !plan.unreachable ? t('planBar.solved') : '')
    const changed = (key) => Boolean(trial.value) && plan[key] !== base.value[key]
    /** Une ligne : libellé, valeur ; `key` d'une valeur du plan pour la signaler calculée ou à l'essai. */
    const row = (label, value, key = '') => ({ label: t(`planBar.short.${label}`), value, note: key ? solved(key) : '', changed: key ? changed(key) : false, key: label })
    const { birthYear, pensionAge } = fireSettings.value
    const rows = {
      goal: [
        row('amount', formatAmount(plan.amount), 'amount'),
        row('date', plan.date ? formatMonthYear(plan.date) : t('planBar.unreachable'), 'date'),
        row('start', formatAmount(plan.start), 'start'),
      ],
      assumptions: [row('rate', `${formatDecimal(plan.rate)} %`, 'rate'), row('inflation', `${formatDecimal(plan.inflation)} %`, 'inflation')],
      portfolio: [row('source', sourceName(plan.source), 'source')],
      savings: [row('monthly', formatAmount(plan.monthly), 'monthly'), row('monthlyEnd', String(dates.value.monthlyEnd))],
      lifestyle: [
        row('expenses', expenses.value.value > 0 ? formatAmount(expenses.value.value) : '–'),
        row('withdrawalStart', String(dates.value.withdrawalStart)),
        row('withdrawalRate', `${formatDecimal(plan.withdrawalRate)} %`, 'withdrawalRate'),
      ],
      you: [row('birthYear', birthYear ? String(birthYear) : '–'), row('pensionAge', String(pensionAge ?? FIRE_DEFAULTS.pensionAge))],
    }
    const group = (key, title, list) => ({ key, title, rows: list, text: list.map((item) => `${item.label} ${item.value}`).join(' · ') })
    return [...PLAN_GROUPS.map((key) => group(key, t(`planBar.groups.${key}`), rows[key])), group('target', t('targetPage.settings.title'), targetRows())]
  })
}
