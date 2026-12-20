<!--
  Models > FIRE, « Ce que tes revenus couvrent déjà » (views/ModelsFirePage.vue) : les revenus de tes placements des
  12 derniers mois (onglet facultatif income : dividendes, loyers, intérêts…) rapportés à tes dépenses annuelles, un an
  plus tôt, par type, et mois par mois face à tes dépenses d'un mois (lib/fireIncome.js, lib/charts/fireIncome.js).
  Sans l'onglet ou sans revenu sur la période, une phrase dit comment l'ajouter. Prop `expenses` : dépenses annuelles.
-->
<template>
  <section aria-labelledby="titre-revenus" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="fire-income">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-revenus" class="text-h3 text-ink">{{ t('fireIncome.title') }}</h2>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('fireIncome.lead') }}</p>
    </div>
    <p v-if="!coverage" class="p-4 text-sm text-ink-2 sm:p-6">{{ ready ? t('fireIncome.none') : t('modelsPage.compare.loading') }}</p>
    <div v-else class="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
      <div>
        <p class="text-4xl font-bold tabular-nums text-ink" data-testid="fire-income-coverage">{{ percent(Math.min(coverage.coverage, 9.99)) }}</p>
        <div
          class="mt-3 h-3 overflow-hidden rounded-full bg-line"
          role="progressbar"
          :aria-valuenow="Math.round(Math.min(coverage.coverage, 1) * 100)"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="t('fireIncome.barLabel')"
        >
          <div class="h-full rounded-full" :class="coverage.coverage >= 1 ? 'bg-success' : 'bg-accent'" :style="{ width: `${Math.min(coverage.coverage, 1) * 100}%` }"></div>
        </div>
        <p class="mt-3 text-sm text-ink-2">
          {{ t('fireIncome.sentence', { total: formatAmount(coverage.total), from: formatMonthKey(coverage.from), to: formatMonthKey(coverage.to), expenses: formatAmount(expenses) }) }}
        </p>
        <p v-if="coverage.previousCoverage !== null" class="mt-1 text-sm text-ink-3">
          {{ t('fireIncome.before', { share: percent(coverage.previousCoverage), total: formatAmount(coverage.previous) }) }}
        </p>
        <ul class="mt-4 space-y-1.5 text-sm">
          <li v-for="item in coverage.kinds" :key="item.kind" class="flex justify-between gap-4">
            <span class="text-ink-2">{{ t(`annualIncome.kinds.${item.kind}`) }}</span>
            <span class="tabular-nums text-ink">{{ formatAmount(item.amount) }} <span class="text-ink-3">· {{ percent(item.share) }}</span></span>
          </li>
        </ul>
      </div>
      <div v-if="isChartVisible('models-fire-income')">
        <p class="text-sm font-medium text-ink">{{ t('fireIncome.chart.title') }}</p>
        <BaseChart class="mt-2" :option="option" :height="240" :label="t('fireIncome.chart.summary', { share: percent(coverage.coverage) })" />
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../charts/BaseChart.vue'
import { useTable } from '../../composables/useTable.js'
import { useTheme } from '../../composables/useTheme.js'
import { fireIncomeOption } from '../../lib/charts/fireIncome.js'
import { incomeCoverage } from '../../lib/fireIncome.js'
import { formatAmount, formatMonthKey, percent } from '../../lib/format.js'
import { isChartVisible } from '../../lib/hiddenCharts.js'
import { readIncome } from '../../lib/income.js'
import { chartInk } from '../../lib/palette.js'

const props = defineProps({
  expenses: { type: Number, required: true }, // dépenses annuelles
  today: { type: String, required: true }, // AAAA-MM-JJ
})

const { t } = useI18n()
const theme = useTheme()

const table = useTable('income') // facultative
const ready = computed(() => !table.loading.value || Boolean(table.data.value))
const coverage = computed(() => (table.data.value ? incomeCoverage(readIncome(table.data.value), props.today, props.expenses) : null))
const option = computed(() => fireIncomeOption(coverage.value, chartInk(theme.isDark.value ? 'dark' : 'light')))
</script>
