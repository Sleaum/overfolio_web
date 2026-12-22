<!--
  Page « Regimes » de la rubrique Simulation (/simulation/regimes, menu à gauche : SimulationLayout.vue) : un marché qui
  alterne entre expansion et crise (chaîne de Markov estimée sur 1928-2025), les deux régimes avec leurs rendements,
  leur volatilité et leur durée moyenne, des trajectoires de ton patrimoine jusqu'à l'objectif, et l'effet du temps
  passé en crise. Portefeuille : composables/useTestedPortfolio.js ; départ, versement, objectif :
  composables/useProjection.js. Calculs : lib/regimes.js et lib/projection.js ; graphiques : lib/charts/regimes.js et
  lib/charts/simulationFan.js. Montants avec formatAmount (masqués par Privacy). Choix gardés par le navigateur
  (lib/preferences.js, « regimes »).
-->
<template>
  <div>
    <header class="max-w-3xl">
      <p class="text-sm font-semibold text-ink-3">{{ MENU_NAMES.regimes }}</p>
      <h1 class="mt-1 text-h2 text-ink">{{ t('simMethods.regimes.title') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('regimesPage.lead') }}</p>
    </header>

    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-reglages">
      <h2 id="titre-reglages" class="sr-only">{{ t('projectionInputs.legend') }}</h2>
      <PortfolioPicker id="rg-source" v-model="prefs.source" :hint="hint" />
      <ProjectionSettings v-if="prefs.projection" id="rg" class="mt-6" :settings="prefs.projection" :hints="projection.hints.value" @reset="projection.reset" />
    </section>

    <PortfolioUnavailable v-if="pageState.status !== 'ready'" class="mt-8" :state="pageState" @fallback="prefs.source = FALLBACK_SOURCE" />

    <template v-else>
      <section aria-labelledby="titre-reperes" class="mt-8">
        <h2 id="titre-reperes" class="sr-only">{{ t('regimesPage.results') }}</h2>
        <dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="kpi in kpis" :key="kpi.label" class="rounded-xl border border-line bg-paper p-5 shadow-soft">
            <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
            <dd class="mt-1 text-2xl font-bold tabular-nums text-ink">{{ kpi.value }}</dd>
            <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
          </div>
        </dl>
      </section>

      <!-- Les deux régimes -->
      <!-- Carte masquable pour tous par le propriétaire (rubrique Visibility, lib/hiddenCharts.js) -->
      <section v-if="isChartVisible('simulation-regimes-history')" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-regimes">
        <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0 max-w-3xl">
            <h2 id="titre-regimes" class="text-h3 text-ink">{{ t('regimesPage.regimes.title') }}</h2>
            <p class="mt-1 text-ink-2">{{ t('regimesPage.regimes.note', { years: crisisYears }) }}</p>
          </div>
          <SegmentedControl v-model="historyView" :options="VIEWS" :label="t('chartUi.display')" />
        </header>
        <div class="p-4 sm:p-6">
          <DataTableView v-if="historyView === 'table'" :columns="historyTable.columns" :rows="historyTable.rows" :numeric="[false, true, true]" :caption="t('regimesPage.regimes.chartTitle')" />
          <BaseChart v-else :option="historyOption" :height="300" :min-width="640" :label="t('regimesPage.regimes.chartTitle')" />
        </div>
        <div class="overflow-x-auto border-t border-line p-4 sm:p-6">
          <table class="w-full min-w-[640px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('regimesPage.regimes.regime') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('regimesPage.regimes.stocksMean') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('regimesPage.regimes.stocksVol') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('regimesPage.regimes.mineMean', { name: sourceName }) }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('regimesPage.regimes.mineVol') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('regimesPage.regimes.duration') }}</th>
                <th scope="col" class="py-2 text-right font-medium">{{ t('regimesPage.regimes.time') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in regimeRows" :key="row.key" class="border-b border-line last:border-0">
                <th scope="row" class="py-2 pr-4 font-medium" :class="row.key === 'crisis' ? 'text-danger' : 'text-ink'">{{ row.name }}</th>
                <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ percent(row.mean) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ percent(row.vol) }}</td>
                <td class="py-2 pr-4 text-right font-semibold tabular-nums text-ink">{{ percent(row.mine.mean) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ percent(row.mine.vol) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ yearsText(row.duration) }}</td>
                <td class="py-2 text-right tabular-nums text-ink-2">{{ percent(row.time) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-4 text-sm text-ink-3">{{ t('regimesPage.regimes.transitions', { stay: percent(MODEL.P[0][0]), leave: percent(MODEL.P[1][0]) }) }}</p>
        </div>
      </section>

      <!-- Éventail -->
      <!-- Carte masquable pour tous par le propriétaire (rubrique Visibility, lib/hiddenCharts.js) -->
      <section v-if="isChartVisible('simulation-regimes-fan')" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-eventail">
        <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0 max-w-3xl">
            <h2 id="titre-eventail" class="text-h3 text-ink">{{ t('regimesPage.chart.title') }}</h2>
            <p class="mt-1 text-ink-2">{{ t('regimesPage.chart.note', { runs: formatNumber(RUNS) }) }}</p>
          </div>
          <SegmentedControl v-model="view" :options="VIEWS" :label="t('chartUi.display')" />
        </header>
        <div class="p-4 sm:p-6">
          <DataTableView v-if="view === 'table'" :columns="table.columns" :rows="table.rows" :numeric="table.numeric" :caption="t('regimesPage.chart.title')" />
          <BaseChart v-else :option="option" :height="420" :min-width="480" :label="summary" />
        </div>
      </section>

      <!-- Effet du temps passé en crise -->
      <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-effet">
        <header class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-effet" class="text-h3 text-ink">{{ t('regimesPage.effect.title') }}</h2>
          <p class="mt-1 max-w-3xl text-ink-2">{{ t('regimesPage.effect.note', { years: horizonYears }) }}</p>
        </header>
        <div class="overflow-x-auto p-4 sm:p-6">
          <table class="w-full min-w-[560px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('regimesPage.effect.time') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('regimesPage.effect.share') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('regimesPage.effect.chance') }}</th>
                <th scope="col" class="py-2 text-right font-medium">{{ t('regimesPage.effect.median', { date: goalDate }) }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in effect" :key="row.low" class="border-b border-line last:border-0">
                <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ bucketLabel(row) }}</th>
                <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ percent(row.share) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ row.chance === null ? '–' : percent(row.chance) }}</td>
                <td class="py-2 text-right tabular-nums text-ink">{{ row.median === null ? '–' : formatAmount(row.median) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="mt-8 max-w-3xl text-ink-2" aria-labelledby="titre-limites">
        <h2 id="titre-limites" class="text-h3 text-ink">{{ t('regimesPage.limitsTitle') }}</h2>
        <p class="mt-3">
          {{ t('regimesPage.sourceText', { name: SOURCE.name }) }}
          <a :href="SOURCE.url" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ t('regimesPage.sourceLink') }}</a>
        </p>
        <ul class="mt-3 list-disc space-y-1 pl-5">
          <li v-for="limit in tList('regimesPage.limits')" :key="limit">{{ limit }}</li>
        </ul>
        <p class="mt-4 text-sm">{{ t('simulationPage.notAdvice') }}</p>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import SegmentedControl from '../components/ui/SegmentedControl.vue'
import BaseChart from '../components/charts/BaseChart.vue'
import DataTableView from '../components/charts/DataTableView.vue'
import PortfolioPicker from '../components/simulation/PortfolioPicker.vue'
import PortfolioUnavailable from '../components/simulation/PortfolioUnavailable.vue'
import ProjectionSettings from '../components/simulation/ProjectionSettings.vue'
import { FALLBACK_SOURCE, PORTFOLIO_SOURCES, useTestedPortfolio } from '../composables/useTestedPortfolio.js'
import { useProjection } from '../composables/useProjection.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { tList } from '../i18n/index.js'
import { RETURNS, SOURCE } from '../lib/backtestData.js'
import { MODEL, RUNS, crisisEffect, duration, regimePortfolio, runRegimes, stationary } from '../lib/regimes.js'
import { addMonths, quantile } from '../lib/projection.js'
import { fanOption } from '../lib/charts/simulationFan.js'
import { regimeYearsOption } from '../lib/charts/regimes.js'
import { formatAmount, formatDecimal, formatMonthYear, formatMonthYearTiny, formatNumber, percent } from '../lib/format.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { isChartVisible } from '../lib/hiddenCharts.js'

const { t } = useI18n()

const VIEWS = [
  { value: 'chart', label: t('chartUi.chart') },
  { value: 'table', label: t('chartUi.table') },
]
const yearsText = (n) => t('regimesPage.years', { count: formatDecimal(n) }, n)

function load() {
  const prefs = { source: 'today', projection: null }
  try {
    const saved = JSON.parse(readPreference('regimes') ?? 'null')
    if (saved && typeof saved === 'object') {
      if (PORTFOLIO_SOURCES.includes(saved.source)) prefs.source = saved.source
      if (saved.projection && typeof saved.projection === 'object') prefs.projection = saved.projection
    }
  } catch {
    // stockage indisponible ou illisible : valeurs par défaut
  }
  return prefs
}

const prefs = reactive(load())
const view = ref('chart')
const historyView = ref('chart')
watch(prefs, (value) => writePreference('regimes', JSON.stringify(value)), { deep: true })

const { state, hint, name: sourceName, portfolio } = useTestedPortfolio(() => prefs.source)
const projection = useProjection(prefs, portfolio)

const pageState = computed(() => {
  if (state.value.status !== 'ready') return state.value
  if (!projection.ready.value || !prefs.projection) return { status: 'loading' }
  return state.value
})
const weights = computed(() => (pageState.value.status === 'ready' ? state.value.testable.weights : null))

/* ---------- Régimes estimés ---------- */

const time = stationary(MODEL.P)
const crisisYears = MODEL.years.filter((_, i) => MODEL.gamma[i][1] > 0.5).join(', ')

const regimeRows = computed(() =>
  ['expansion', 'crisis'].map((key, j) => ({
    key,
    name: t(`regimesPage.regimes.${key}`),
    mean: MODEL.mean[j],
    vol: MODEL.vol[j],
    mine: weights.value ? regimePortfolio(weights.value, MODEL.series[j]) : { mean: 0, vol: 0 },
    duration: duration(MODEL.P, j),
    time: time[j],
  })),
)

const historyYears = MODEL.years.map((year, i) => ({ year, r: RETURNS.stocks[i], crisis: MODEL.gamma[i][1] }))
const historyOption = computed(() =>
  regimeYearsOption(historyYears, {
    expansion: t('regimesPage.regimes.expansion'),
    crisis: t('regimesPage.regimes.crisis'),
    stocks: t('regimesPage.regimes.stocksReturn'),
    probability: t('regimesPage.regimes.probability'),
  }),
)
const historyTable = computed(() => ({
  columns: [t('regimesPage.regimes.year'), t('regimesPage.regimes.stocksReturn'), t('regimesPage.regimes.probability')],
  rows: historyYears.map((point) => [String(point.year), percent(point.r), percent(point.crisis)]),
}))

/* ---------- Trajectoires ---------- */

const result = computed(() =>
  weights.value
    ? runRegimes(weights.value, { ...projection.values.value, months: projection.months.value, goal: projection.goal.value?.amount ?? null })
    : null,
)
const effect = computed(() => (result.value ? crisisEffect(result.value.outcomes) : []))
const horizonYears = computed(() => Math.ceil(projection.months.value / 12))

const dateAt = (month) => addMonths(projection.startDate.value, month)
const goalDate = computed(() => formatMonthYear(projection.goal.value?.iso ?? dateAt(projection.months.value)))

const points = computed(() => {
  if (!result.value) return []
  const start = projection.values.value.start
  return [
    { month: 0, label: t('projectionInputs.today'), title: t('projectionInputs.today'), values: [start, start, start, start, start] },
    ...result.value.checkpoints.map((point) => ({ ...point, label: formatMonthYearTiny(dateAt(point.month)), title: formatMonthYear(dateAt(point.month)) })),
  ]
})
const goalPoint = computed(() => {
  const goal = projection.goal.value
  const point = goal && points.value.find((p) => p.month === goal.months)
  return point ? { label: point.label, amount: goal.amount } : null
})
const option = computed(() => fanOption(points.value, goalPoint.value))

const bucketLabel = (row) =>
  row.high >= 1 ? t('regimesPage.effect.more', { low: percent(row.low) }) : t('regimesPage.effect.between', { low: percent(row.low), high: percent(row.high) })

const kpis = computed(() => {
  const r = result.value
  if (!r) return []
  const goal = projection.goal.value
  const meanShare = r.outcomes.reduce((s, o) => s + o.share, 0) / r.outcomes.length
  return [
    {
      label: t('regimesPage.kpi.chance'),
      value: r.goalChance === null ? '–' : percent(r.goalChance),
      hint: goal ? t('regimesPage.kpi.chanceHint', { amount: formatAmount(goal.amount), date: goalDate.value, ever: percent(r.everChance) }) : t('regimesPage.kpi.noGoal'),
    },
    { label: t('regimesPage.kpi.median'), value: formatAmount(quantile(r.finals, 0.5)), hint: t('regimesPage.kpi.medianHint', { date: goalDate.value }) },
    { label: t('regimesPage.kpi.crisisTime'), value: percent(meanShare), hint: t('regimesPage.kpi.crisisTimeHint', { years: horizonYears.value }) },
    { label: t('regimesPage.kpi.crisisLength'), value: yearsText(duration(MODEL.P, 1)), hint: t('regimesPage.kpi.crisisLengthHint', { expansion: yearsText(duration(MODEL.P, 0)) }) },
  ]
})

const table = computed(() => ({
  columns: [t('regimesPage.chart.date'), t('simulation.p10'), t('simulation.p25'), t('simulation.median'), t('simulation.p75'), t('simulation.p90')],
  numeric: [false, true, true, true, true, true],
  rows: points.value.map((point) => [point.title, ...point.values.map((value) => formatAmount(value))]),
}))

const summary = computed(() => {
  const r = result.value
  if (!r) return ''
  return t('regimesPage.chart.summary', {
    name: sourceName.value,
    median: formatAmount(quantile(r.finals, 0.5)),
    date: goalDate.value,
    chance: r.goalChance === null ? '–' : percent(r.goalChance),
  })
})
</script>
