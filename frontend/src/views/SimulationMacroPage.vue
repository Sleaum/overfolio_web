<!--
  Page « Macro factors » de la rubrique Simulation (/simulation/macro-factors, menu à gauche : SimulationLayout.vue) :
  l'inflation, la croissance et le taux à 10 ans simulés ensemble (VAR estimé sur 1930-2025), les rendements des
  actifs qui en découlent selon leurs sensibilités, ton patrimoine jusqu'à l'objectif (en monnaie courante et
  d'aujourd'hui), et les situations où ton portefeuille souffre le plus. Portefeuille :
  composables/useTestedPortfolio.js ; départ, versement, objectif : composables/useProjection.js. Calculs :
  lib/macro.js, lib/macroData.js et lib/projection.js ; graphiques : lib/charts/macro.js et lib/charts/simulationFan.js.
  Montants avec formatAmount (masqués par Privacy). Choix gardés par le navigateur (lib/preferences.js, « macro »).
-->
<template>
  <div>
    <header class="max-w-3xl">
      <p class="text-sm font-semibold text-ink-3">{{ MENU_NAMES.macro }}</p>
      <h1 class="mt-1 text-h2 text-ink">{{ t('simMethods.macro.title') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('macroPage.lead') }}</p>
    </header>

    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-reglages">
      <h2 id="titre-reglages" class="sr-only">{{ t('projectionInputs.legend') }}</h2>
      <PortfolioPicker id="mf-source" v-model="prefs.source" :hint="hint" />
      <ProjectionSettings v-if="prefs.projection" id="mf" class="mt-6" :settings="prefs.projection" :hints="projection.hints.value" @reset="projection.reset" />
    </section>

    <PortfolioUnavailable v-if="pageState.status !== 'ready'" class="mt-8" :state="pageState" @fallback="prefs.source = FALLBACK_SOURCE" />

    <template v-else>
      <section aria-labelledby="titre-reperes" class="mt-8">
        <h2 id="titre-reperes" class="sr-only">{{ t('macroPage.results') }}</h2>
        <dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="kpi in kpis" :key="kpi.label" class="rounded-xl border border-line bg-paper p-5 shadow-soft">
            <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
            <dd class="mt-1 text-2xl font-bold tabular-nums text-ink">{{ kpi.value }}</dd>
            <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
          </div>
        </dl>
      </section>

      <!-- Les variables simulées -->
      <!-- Carte masquable pour tous par le propriétaire (page Simulation visibility, lib/hiddenCharts.js) -->
      <section v-if="isChartVisible('simulation-macro-factors')" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-facteurs">
        <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0 max-w-3xl">
            <h2 id="titre-facteurs" class="text-h3 text-ink">{{ t('macroPage.factors.title') }}</h2>
            <p class="mt-1 text-ink-2">{{ t('macroPage.factors.note', { year: LAST_MACRO_YEAR, inflation: percent(MODEL.var.last[0]), growth: percent(MODEL.var.last[1]), rate: percent(MODEL.var.last[2]) }) }}</p>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <SegmentedControl v-model="prefs.factor" :options="FACTOR_OPTIONS" :label="t('macroPage.factors.choose')" />
            <SegmentedControl v-model="factorView" :options="VIEWS" :label="t('chartUi.display')" />
          </div>
        </header>
        <div class="p-4 sm:p-6">
          <DataTableView v-if="factorView === 'table'" :columns="factorTable.columns" :rows="factorTable.rows" :numeric="factorTable.numeric" :caption="t(`macroPage.factors.${prefs.factor}`)" />
          <BaseChart v-else :option="factorOption" :height="320" :min-width="480" :label="t(`macroPage.factors.${prefs.factor}`)" />
        </div>
      </section>

      <!-- Sensibilités -->
      <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-sensibilites">
        <header class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-sensibilites" class="text-h3 text-ink">{{ t('macroPage.sensitivity.title') }}</h2>
          <p class="mt-1 max-w-3xl text-ink-2">{{ t('macroPage.sensitivity.note') }}</p>
        </header>
        <div class="overflow-x-auto p-4 sm:p-6">
          <table class="w-full min-w-[640px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('macroPage.sensitivity.series') }}</th>
                <th v-for="factor in FACTORS" :key="factor" scope="col" class="py-2 pr-4 text-right font-medium">{{ t(`macroPage.sensitivity.${factor}`) }}</th>
                <th scope="col" class="py-2 text-right font-medium">{{ t('macroPage.sensitivity.r2') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in sensitivityRows" :key="row.key" class="border-b border-line last:border-0" :class="row.key === 'mine' ? 'font-semibold' : ''">
                <th scope="row" class="py-2 pr-4 text-ink" :class="row.key === 'mine' ? 'font-semibold' : 'font-medium'">{{ row.name }}</th>
                <td v-for="(b, k) in row.beta" :key="k" class="py-2 pr-4 text-right tabular-nums" :class="b < 0 ? 'text-danger' : 'text-ink'">{{ signedDecimal(b) }}</td>
                <td class="py-2 text-right tabular-nums text-ink-2">{{ row.r2 === null ? '–' : percent(row.r2) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-4 text-sm text-ink-3">{{ t('macroPage.sensitivity.r2Note') }}</p>
        </div>
      </section>

      <!-- Situations -->
      <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-situations">
        <header class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-situations" class="text-h3 text-ink">{{ t('macroPage.situations.title') }}</h2>
          <p class="mt-1 max-w-3xl text-ink-2">{{ t('macroPage.situations.note', { threshold: percent(HIGH_INFLATION) }) }}</p>
        </header>
        <div class="overflow-x-auto p-4 sm:p-6">
          <table class="w-full min-w-[680px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('macroPage.situations.situation') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('macroPage.situations.share') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('macroPage.situations.simulated') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('macroPage.situations.pastYears') }}</th>
                <th scope="col" class="py-2 text-right font-medium">{{ t('macroPage.situations.past') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in situationRows" :key="row.key" class="border-b border-line last:border-0">
                <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ row.name }}</th>
                <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ percent(row.share) }}</td>
                <td class="py-2 pr-4 text-right font-semibold tabular-nums" :class="row.mean !== null && row.mean < 0 ? 'text-danger' : 'text-ink'">{{ row.mean === null ? '–' : signedPercent(row.mean) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink-2" :title="row.years.join(', ')">{{ formatNumber(row.years.length) }}</td>
                <td class="py-2 text-right tabular-nums" :class="row.pastMean !== null && row.pastMean < 0 ? 'text-danger' : 'text-ink-2'">{{ row.pastMean === null ? '–' : signedPercent(row.pastMean) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-4 text-sm text-ink-3">{{ t('macroPage.situations.sorted') }}</p>
        </div>
      </section>

      <!-- Éventail du patrimoine -->
      <!-- Carte masquable pour tous par le propriétaire (page Simulation visibility, lib/hiddenCharts.js) -->
      <section v-if="isChartVisible('simulation-macro-fan')" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-eventail">
        <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0 max-w-3xl">
            <h2 id="titre-eventail" class="text-h3 text-ink">{{ t('macroPage.chart.title') }}</h2>
            <p class="mt-1 text-ink-2">{{ t('macroPage.chart.note', { runs: formatNumber(RUNS) }) }}</p>
          </div>
          <SegmentedControl v-model="view" :options="VIEWS" :label="t('chartUi.display')" />
        </header>
        <div class="p-4 sm:p-6">
          <DataTableView v-if="view === 'table'" :columns="table.columns" :rows="table.rows" :numeric="table.numeric" :caption="t('macroPage.chart.title')" />
          <BaseChart v-else :option="option" :height="420" :min-width="480" :label="summary" />
        </div>
      </section>

      <section class="mt-8 max-w-3xl text-ink-2" aria-labelledby="titre-limites">
        <h2 id="titre-limites" class="text-h3 text-ink">{{ t('macroPage.limitsTitle') }}</h2>
        <p class="mt-3">{{ t('macroPage.sourceText', { name: SOURCE.name }) }}</p>
        <ul class="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          <li v-for="source in [SOURCE, ...MACRO_SOURCES]" :key="source.url">
            <a :href="source.url" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ source.name }}</a>
          </li>
        </ul>
        <ul class="mt-3 list-disc space-y-1 pl-5">
          <li v-for="limit in tList('macroPage.limits')" :key="limit">{{ limit }}</li>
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
import { SOURCE } from '../lib/backtestData.js'
import { MACRO_SOURCES, MACRO_YEARS } from '../lib/macroData.js'
import { FACTORS, HIGH_INFLATION, MACRO_SERIES, MODEL, RUNS, SITUATIONS, historicalPortfolio, portfolioSensitivity, runMacro } from '../lib/macro.js'
import { addMonths, quantile } from '../lib/projection.js'
import { fanOption } from '../lib/charts/simulationFan.js'
import { factorFanOption } from '../lib/charts/macro.js'
import { formatAmount, formatDecimal2, formatMonthYear, formatMonthYearTiny, formatNumber, percent } from '../lib/format.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { isChartVisible } from '../lib/hiddenCharts.js'

const { t } = useI18n()

const VIEWS = [
  { value: 'chart', label: t('chartUi.chart') },
  { value: 'table', label: t('chartUi.table') },
]
const SHOWN_FACTORS = ['inflation', 'growth', 'rate']
const LAST_MACRO_YEAR = MACRO_YEARS[MACRO_YEARS.length - 1]
const FACTOR_OPTIONS = SHOWN_FACTORS.map((key) => ({ value: key, label: t(`macroPage.factors.${key}Short`) }))

const signedPercent = (x) => (x > 0 ? `+${percent(x)}` : percent(x))
const signedDecimal = (x) => (x > 0 ? `+${formatDecimal2(x)}` : formatDecimal2(x))

function load() {
  const prefs = { source: 'today', projection: null, factor: 'inflation' }
  try {
    const saved = JSON.parse(readPreference('macro') ?? 'null')
    if (saved && typeof saved === 'object') {
      if (PORTFOLIO_SOURCES.includes(saved.source)) prefs.source = saved.source
      if (saved.projection && typeof saved.projection === 'object') prefs.projection = saved.projection
      if (SHOWN_FACTORS.includes(saved.factor)) prefs.factor = saved.factor
    }
  } catch {
    // stockage indisponible ou illisible : valeurs par défaut
  }
  return prefs
}

const prefs = reactive(load())
const view = ref('chart')
const factorView = ref('chart')
watch(prefs, (value) => writePreference('macro', JSON.stringify(value)), { deep: true })

const { state, hint, name: sourceName, portfolio } = useTestedPortfolio(() => prefs.source)
const projection = useProjection(prefs, portfolio)

const pageState = computed(() => {
  if (state.value.status !== 'ready') return state.value
  if (!projection.ready.value || !prefs.projection) return { status: 'loading' }
  return state.value
})
const weights = computed(() => (pageState.value.status === 'ready' ? state.value.testable.weights : null))

/* ---------- Calculs ---------- */

const result = computed(() =>
  weights.value ? runMacro(weights.value, { ...projection.values.value, months: projection.months.value, goal: projection.goal.value?.amount ?? null }) : null,
)
const past = computed(() => (weights.value ? historicalPortfolio(weights.value) : null))

const dateAt = (month) => addMonths(projection.startDate.value, month)
const goalDate = computed(() => formatMonthYear(projection.goal.value?.iso ?? dateAt(projection.months.value)))
const situationName = (key) => key.split('-').map((part) => t(`macroPage.situations.parts.${part}`)).join(', ')

const situationRows = computed(() => {
  if (!result.value || !past.value) return []
  return SITUATIONS.map((key) => ({
    key,
    name: situationName(key),
    share: result.value.situations[key].share,
    mean: result.value.situations[key].mean,
    years: past.value[key].years,
    pastMean: past.value[key].mean,
  })).sort((a, b) => (a.mean ?? Infinity) - (b.mean ?? Infinity))
})

const sensitivityRows = computed(() => {
  const rows = MACRO_SERIES.map((series) => ({ key: series, name: t(`testedPortfolio.series.${series}`), ...MODEL.sensitivities[series] }))
  if (weights.value) rows.push({ key: 'mine', name: sourceName.value, ...portfolioSensitivity(weights.value), r2: null })
  return rows
})

/* ---------- Graphiques ---------- */

const factorPoints = computed(() => {
  if (!result.value) return []
  const startIndex = SHOWN_FACTORS.indexOf(prefs.factor)
  const now = MODEL.var.last[startIndex]
  return [
    { label: String(LAST_MACRO_YEAR), title: String(LAST_MACRO_YEAR), values: [now, now, now, now, now] },
    // Année k simulée : la k-ième après la dernière année connue
    ...result.value.factors[prefs.factor].map((values, k) => ({ label: String(LAST_MACRO_YEAR + k + 1), title: String(LAST_MACRO_YEAR + k + 1), values })),
  ]
})
const fanNames = { median: t('simulation.median'), range50: t('simulation.range50'), range80: t('simulation.range80') }
const factorOption = computed(() => factorFanOption(factorPoints.value, fanNames))
const factorTable = computed(() => ({
  columns: [t('macroPage.chart.date'), percent(0.1), percent(0.25), t('simulation.median'), percent(0.75), percent(0.9)],
  numeric: [false, true, true, true, true, true],
  rows: factorPoints.value.map((point) => [point.title, ...point.values.map((value) => percent(value))]),
}))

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

const table = computed(() => ({
  columns: [t('macroPage.chart.date'), t('simulation.p10'), t('simulation.p25'), t('simulation.median'), t('simulation.p75'), t('simulation.p90')],
  numeric: [false, true, true, true, true, true],
  rows: points.value.map((point) => [point.title, ...point.values.map((value) => formatAmount(value))]),
}))

const kpis = computed(() => {
  const r = result.value
  if (!r) return []
  const goal = projection.goal.value
  const worst = situationRows.value[0]
  return [
    {
      label: t('macroPage.kpi.chance'),
      value: r.goalChance === null ? '–' : percent(r.goalChance),
      hint: goal ? t('macroPage.kpi.chanceHint', { amount: formatAmount(goal.amount), date: goalDate.value }) : t('macroPage.kpi.noGoal'),
    },
    { label: t('macroPage.kpi.median'), value: formatAmount(quantile(r.finals, 0.5)), hint: t('macroPage.kpi.medianHint', { date: goalDate.value }) },
    { label: t('macroPage.kpi.real'), value: formatAmount(quantile(r.realFinals, 0.5)), hint: t('macroPage.kpi.realHint') },
    {
      label: t('macroPage.kpi.worst'),
      value: worst?.mean === null || !worst ? '–' : signedPercent(worst.mean),
      hint: worst ? t('macroPage.kpi.worstHint', { situation: worst.name }) : '',
    },
  ]
})

const summary = computed(() => {
  const r = result.value
  if (!r) return ''
  return t('macroPage.chart.summary', {
    name: sourceName.value,
    median: formatAmount(quantile(r.finals, 0.5)),
    real: formatAmount(quantile(r.realFinals, 0.5)),
    date: goalDate.value,
  })
})
</script>
