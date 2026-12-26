<!--
  Page Budget : ton épargne du mois, au-dessus du diagramme de flux. Trois cases : taux d'épargne, dépenses du mois,
  mois de dépenses couverts par tes liquidités (épargne de précaution). Calculs dans lib/budgetSavings.js ; la table
  budget vient du graphique (ChartView), portfolio est lue ici (facultative : sans elle, la troisième case dit « – »).
-->
<template>
  <section
    v-if="summary"
    aria-labelledby="titre-epargne"
    class="rounded-xl border border-line bg-paper shadow-soft"
    :class="inMenuClass"
    data-testid="budget-savings"
  >
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-epargne" class="text-h3 text-ink">{{ t('budgetSavings.title') }}</h2>
      <p class="mt-1 text-sm text-ink-2">{{ t('budgetSavings.lead') }}</p>
    </div>
    <dl class="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3 sm:p-6">
      <div v-for="kpi in kpis" :key="kpi.key" class="rounded-lg border border-line bg-wash p-4">
        <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
        <dd class="mt-1 text-2xl font-bold tabular-nums text-ink">{{ kpi.value }}</dd>
        <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
      </div>
    </dl>
  </section>
</template>

<script setup>
import { inMenuClass, sideRow, useSideFigures } from '../lib/sideFigures.js'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTable } from '../composables/useTable.js'
import { budgetSavings, liquidAssets, monthsCovered } from '../lib/budgetSavings.js'
import { formatAmount, formatDecimal, percent } from '../lib/format.js'

const { t } = useI18n()

const props = defineProps({
  budget: { type: Object, default: null }, // table budget, déjà lue par le graphique
})

const portfolio = useTable('portfolio')

const summary = computed(() => {
  if (!props.budget) return null
  try {
    return budgetSavings(props.budget)
  } catch {
    return null // colonnes manquantes : le graphique dit déjà ce qui ne va pas
  }
})

const kpis = computed(() => {
  const s = summary.value
  if (!s) return []
  const liquid = liquidAssets(portfolio.data.value)
  const months = monthsCovered(liquid, s.expenses)
  const liquidHint = () => {
    if (months !== null) return t('budgetSavings.coveredHint', { amount: formatAmount(liquid) })
    if (portfolio.loading.value && !portfolio.data.value) return t('budgetSavings.loading')
    if (!portfolio.data.value) return t('budgetSavings.noPortfolio')
    return t('budgetSavings.noExpenses')
  }
  return [
    {
      key: 'rate',
      label: t('budgetSavings.rate'),
      value: s.rate === null ? '–' : percent(s.rate),
      hint: s.savingsFound
        ? t('budgetSavings.rateHint', { savings: formatAmount(s.savings), income: formatAmount(s.income) })
        : t('budgetSavings.noSavings'),
    },
    {
      key: 'expenses',
      label: t('budgetSavings.expenses'),
      value: formatAmount(s.expenses),
      hint: s.savingsFound ? t('budgetSavings.expensesHint') : t('budgetSavings.expensesNoSavings'),
    },
    {
      key: 'covered',
      label: t('budgetSavings.covered'),
      value: months === null ? '–' : t('budgetSavings.months', { n: formatDecimal(months) }),
      hint: liquidHint(),
    },
  ]
})

useSideFigures(() => {
  const s = summary.value
  if (!s) return null
  const [rate, expenses, covered] = kpis.value
  return {
    period: t('sideFigures.thisMonth'),
    rows: [
      s.savingsFound ? { key: 'savings', label: t('sideFigures.savings'), value: formatAmount(s.savings), hint: rate.hint } : null,
      sideRow(rate, { sub: s.savingsFound }),
      sideRow(expenses),
      sideRow(covered),
      { key: 'advised', label: '', value: t('sideFigures.advised'), sub: true },
    ].filter(Boolean),
  }
})
</script>
