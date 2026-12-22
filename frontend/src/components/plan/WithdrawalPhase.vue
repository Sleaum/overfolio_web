<!--
  « Après ton objectif : vivre de ton capital » : la phase de retrait, une fois la date de ton plan atteinte (trois
  stratégies, taux sûr, risque de séquence ; lib/withdrawals.js), sur les mêmes trajectoires que la page Monte Carlo
  (composables/useMonteCarlo.js). Taux de retrait : celui de ton plan ; durée et stratégie : ici, retenues par le
  navigateur. Montants en monnaie d'aujourd'hui.
-->
<template>
  <section class="rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-retraits" data-testid="mc-withdrawals">
    <header class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-retraits" class="text-h3 text-ink">{{ t('simulationPage.withdrawals.title') }}</h2>
      <p class="mt-1 max-w-3xl text-ink-2">
        {{ t('simulationPage.withdrawals.lead', { date: goalLabel, years: formatNumber(settings.withdrawalYears) }) }}
        <span v-if="computingWithdrawals" class="ml-1 text-ink-3">{{ t('simulationPage.computing') }}</span>
      </p>
    </header>
    <div class="grid gap-x-6 gap-y-5 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
      <NumberField id="sim-duree" v-model="settings.withdrawalYears" :label="t('simulationPage.withdrawals.years')" :suffix="t('simulationPage.withdrawals.yearsUnit')" :step="5" :hint="t('simulationPage.withdrawals.yearsHint')" />
      <div>
        <p class="text-sm font-medium text-ink">{{ t('simulationPage.withdrawals.strategy') }}</p>
        <SegmentedControl v-model="settings.withdrawalStrategy" class="mt-1" :options="STRATEGY_OPTIONS" :label="t('simulationPage.withdrawals.strategy')" />
        <p class="mt-1 text-sm text-ink-3">{{ t(`simulationPage.withdrawals.strategies.${settings.withdrawalStrategy}.hint`) }}</p>
      </div>
    </div>
    <div v-if="!withdrawals" role="status" class="mx-4 mb-6 flex h-40 items-center justify-center rounded-lg bg-wash text-ink-2 motion-safe:animate-pulse sm:mx-6">
      {{ t('simulationPage.computingRuns', { runs: formatNumber(WITHDRAWAL_RUNS) }) }}
    </div>
    <template v-else>
      <div class="border-t border-line px-4 py-4 sm:px-6" aria-live="polite">
        <p class="text-ink" data-testid="mc-withdrawals-start">{{ startText }}</p>
        <p class="mt-2 font-semibold text-ink" data-testid="mc-withdrawals-safe">{{ safeText }}</p>
        <p v-if="withdrawals.sequence" class="mt-2 text-ink-2" data-testid="mc-withdrawals-sequence">{{ sequenceText }}</p>
      </div>
      <!-- Les trois stratégies sur les mêmes tirages -->
      <div class="overflow-x-auto border-t border-line">
        <table class="w-full min-w-[44rem] border-collapse text-sm">
          <caption class="sr-only">{{ t('simulationPage.withdrawals.tableCaption', { years: formatNumber(settings.withdrawalYears) }) }}</caption>
          <thead>
            <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
              <th scope="col" class="px-4 py-3 sm:px-6">{{ t('simulationPage.withdrawals.cols.strategy') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('simulationPage.withdrawals.cols.success', { years: formatNumber(settings.withdrawalYears) }) }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('simulationPage.withdrawals.cols.income') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('simulationPage.withdrawals.cols.low') }}</th>
              <th scope="col" class="px-4 py-3 text-right sm:px-6">{{ t('simulationPage.withdrawals.cols.final') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in strategyRows" :key="row.key" class="border-b border-line last:border-b-0" :class="row.key === settings.withdrawalStrategy ? 'bg-accent-wash' : ''">
              <th scope="row" class="px-4 py-2.5 text-left font-medium text-ink sm:px-6">{{ row.name }}</th>
              <td class="px-3 py-2.5 text-right font-semibold tabular-nums" :class="row.tone">{{ row.success }}</td>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ row.income }}</td>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ row.low }}</td>
              <td class="px-4 py-2.5 text-right tabular-nums text-ink sm:px-6">{{ row.final }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="border-t border-line px-4 py-3 text-xs text-ink-3 sm:px-6">{{ t('simulationPage.withdrawals.tableHelp', { currency: currencyLabel() }) }}</p>
      <!-- Éventail du capital placé pendant la retraite, pour la stratégie choisie -->
      <div v-if="isChartVisible('simulation-monteCarlo-withdrawals')" class="border-t border-line p-4 sm:p-6">
        <p class="text-sm font-medium text-ink">{{ t('simulationPage.withdrawals.fanTitle', { strategy: t(`simulationPage.withdrawals.strategies.${settings.withdrawalStrategy}.name`) }) }}</p>
        <BaseChart class="mt-2" :option="withdrawalOption" :height="340" :min-width="560" :label="withdrawalSummary" />
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import SegmentedControl from '../ui/SegmentedControl.vue'
import NumberField from '../ui/NumberField.vue'
import BaseChart from '../charts/BaseChart.vue'
import { useSimulationWorker } from '../../composables/useMonteCarlo.js'
import { fanOption } from '../../lib/charts/simulationFan.js'
import { currencyLabel, formatAmount, formatMonthYear, formatNumber, percent, percentPrecise } from '../../lib/format.js'
import { isChartVisible } from '../../lib/hiddenCharts.js'
import { SEQUENCE_YEARS, STRATEGIES, WITHDRAWAL_RUNS } from '../../lib/withdrawals.js'

const props = defineProps({
  plan: { type: Object, required: true }, // plan en vigueur (composables/usePlan.js), avec une date
  settings: { type: Object, required: true }, // réglages avancés de Monte Carlo, modifiés en place
  params: { type: Object, default: null }, // paramètres de la simulation (monteCarloParams)
})

const { t } = useI18n()

const STRATEGY_OPTIONS = STRATEGIES.map((value) => ({ value, label: t(`simulationPage.withdrawals.strategies.${value}.name`) }))

// Taux de retrait et durée, sur les mêmes hypothèses que la simulation
const retirement = computed(() => ({
  rate: Math.min(0.2, Math.max(0, props.plan.withdrawalRate) / 100),
  years: Math.min(60, Math.max(1, Math.round(Number(props.settings.withdrawalYears) || 30))),
}))
const { result: withdrawals, computing: computingWithdrawals } = useSimulationWorker('withdrawals', () => ({ params: props.params, retirement: retirement.value }), {
  first: 150,
  next: 500,
})

const goalLabel = computed(() => formatMonthYear(props.plan.date))
const goalYear = computed(() => Number((props.plan.date || '').slice(0, 4)))
const startText = computed(() => {
  const [p10, , p50] = withdrawals.value.start
  return t('simulationPage.withdrawals.start', {
    date: goalLabel.value,
    median: formatAmount(p50),
    low: formatAmount(p10),
    rate: percent(retirement.value.rate),
    income: formatAmount(p50 * retirement.value.rate),
  })
})
const safeText = computed(() => {
  const safe = withdrawals.value.safe
  const years = formatNumber(retirement.value.years)
  if (safe === null) return t('simulationPage.withdrawals.safeNone', { years })
  return t('simulationPage.withdrawals.safe', { years, rate: percentPrecise(safe), income: formatAmount(withdrawals.value.start[2] * safe) })
})
const sequenceText = computed(() =>
  t('simulationPage.withdrawals.sequence', {
    years: formatNumber(SEQUENCE_YEARS),
    worst: percent(withdrawals.value.sequence.worst),
    rest: percent(withdrawals.value.sequence.rest),
  }),
)
const strategyRows = computed(() =>
  STRATEGIES.map((key) => {
    const s = withdrawals.value.strategies[key]
    return {
      key,
      name: t(`simulationPage.withdrawals.strategies.${key}.name`),
      success: percent(s.success),
      tone: s.success >= 0.9 ? 'text-success' : s.success < 0.75 ? 'text-danger' : 'text-ink',
      income: formatAmount(s.incomeMedian),
      low: formatAmount(s.incomeLow),
      final: formatAmount(s.finalMedian),
    }
  }),
)
const withdrawalPoints = computed(() => {
  if (!withdrawals.value) return []
  const strategy = withdrawals.value.strategies[props.settings.withdrawalStrategy] ?? withdrawals.value.strategies.fixed
  return [
    { label: String(goalYear.value), month: 0, values: withdrawals.value.start },
    ...strategy.fan.map((values, k) => ({ label: String(goalYear.value + k + 1), month: (k + 1) * 12, values })),
  ]
})
const withdrawalOption = computed(() => fanOption(withdrawalPoints.value, null))
const withdrawalSummary = computed(() => {
  const strategy = withdrawals.value?.strategies[props.settings.withdrawalStrategy]
  if (!strategy) return ''
  return t('simulationPage.withdrawals.summary', {
    strategy: t(`simulationPage.withdrawals.strategies.${props.settings.withdrawalStrategy}.name`),
    years: formatNumber(retirement.value.years),
    success: percent(strategy.success),
    median: formatAmount(strategy.finalMedian),
  })
})
</script>
