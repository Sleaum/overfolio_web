<!--
  Page « Bootstrap » de la rubrique Simulation (/simulation/bootstrap, menu à gauche : SimulationLayout.vue) : des
  milliers de trajectoires de ton patrimoine faites de vraies années de marché (1928-2025), tirées par blocs d'années
  consécutives, jusqu'à ton objectif : éventail (médiane, fourchettes), chance d'atteindre l'objectif, taille des blocs
  à régler et comparaison avec une loi normale (comme Monte Carlo). Portefeuille : composables/useTestedPortfolio.js ;
  départ, versement, objectif : composables/useProjection.js. Calculs : lib/bootstrap.js et lib/projection.js ;
  graphique : lib/charts/simulationFan.js (celui de Monte Carlo). Montants avec formatAmount (masqués par Privacy).
  Choix gardés par le navigateur (lib/preferences.js, « bootstrap »).
-->
<template>
  <div>
    <header class="max-w-3xl">
      <p class="text-sm font-semibold text-ink-3">{{ MENU_NAMES.bootstrap }}</p>
      <h1 class="mt-1 text-h2 text-ink">{{ t('simMethods.bootstrap.title') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('bootstrapPage.lead', { runs: formatNumber(RUNS) }) }}</p>
    </header>

    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-reglages">
      <h2 id="titre-reglages" class="sr-only">{{ t('projectionInputs.legend') }}</h2>
      <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <PortfolioPicker id="bs-source" v-model="prefs.source" :hint="hint" class="min-w-0 flex-1" />
        <div>
          <p class="text-sm font-medium text-ink">{{ t('bootstrapPage.block') }}</p>
          <SegmentedControl v-model="blockValue" class="mt-1" :options="BLOCK_OPTIONS" :label="t('bootstrapPage.block')" />
          <p class="mt-1 max-w-xs text-sm text-ink-3">{{ t('bootstrapPage.blockHint') }}</p>
        </div>
      </div>
      <ProjectionSettings v-if="prefs.projection" id="bs" class="mt-6" :settings="prefs.projection" :hints="projection.hints.value" @reset="projection.reset" />
    </section>

    <PortfolioUnavailable v-if="pageState.status !== 'ready'" class="mt-8" :state="pageState" @fallback="prefs.source = FALLBACK_SOURCE" />

    <template v-else>
      <section aria-labelledby="titre-reperes" class="mt-8">
        <h2 id="titre-reperes" class="sr-only">{{ t('bootstrapPage.results') }}</h2>
        <dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="kpi in kpis" :key="kpi.label" class="rounded-xl border border-line bg-paper p-5 shadow-soft">
            <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
            <dd class="mt-1 text-2xl font-bold tabular-nums text-ink">{{ kpi.value }}</dd>
            <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
          </div>
        </dl>
      </section>

      <!-- Carte masquable pour tous par le propriétaire (rubrique Visibility, lib/hiddenCharts.js) -->
      <section v-if="isChartVisible('simulation-bootstrap-fan')" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-eventail">
        <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0 max-w-3xl">
            <h2 id="titre-eventail" class="text-h3 text-ink">{{ t('bootstrapPage.chart.title') }}</h2>
            <p class="mt-1 text-ink-2">{{ t('bootstrapPage.chart.note', { block: blockLabel(prefs.block) }) }}</p>
          </div>
          <SegmentedControl v-model="view" :options="VIEWS" :label="t('chartUi.display')" />
        </header>
        <div class="p-4 sm:p-6">
          <DataTableView v-if="view === 'table'" :columns="table.columns" :rows="table.rows" :numeric="table.numeric" :caption="t('bootstrapPage.chart.title')" />
          <BaseChart v-else :option="option" :height="420" :min-width="480" :label="summary" />
        </div>
      </section>

      <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-comparaison">
        <header class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-comparaison" class="text-h3 text-ink">{{ t('bootstrapPage.compare.title') }}</h2>
          <p class="mt-1 max-w-3xl text-ink-2">{{ t('bootstrapPage.compare.note', { mean: percent(history.mean), vol: percent(history.vol) }) }}</p>
        </header>
        <div class="overflow-x-auto p-4 sm:p-6">
          <table class="w-full min-w-[560px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('bootstrapPage.compare.measure') }}</th>
                <th v-for="col in compared" :key="col.key" scope="col" class="py-2 pr-4 text-right font-medium" :class="col.key === 'block' ? 'text-ink' : ''">{{ col.name }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in compareRows" :key="row.label" class="border-b border-line last:border-0">
                <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ row.label }}</th>
                <td v-for="(cell, i) in row.cells" :key="i" class="py-2 pr-4 text-right tabular-nums" :class="i === 0 ? 'font-semibold text-ink' : 'text-ink-2'">{{ cell }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-4 text-sm text-ink-3">
            {{ t('bootstrapPage.compare.monteCarlo') }}
            <RouterLink to="/simulation" class="font-semibold text-accent underline-offset-4 hover:underline">{{ MENU_NAMES.monteCarlo }}</RouterLink>
          </p>
        </div>
      </section>

      <section class="mt-8 max-w-3xl text-ink-2" aria-labelledby="titre-limites">
        <h2 id="titre-limites" class="text-h3 text-ink">{{ t('bootstrapPage.limitsTitle') }}</h2>
        <p class="mt-3">
          {{ t('bootstrapPage.sourceText', { name: SOURCE.name }) }}
          <a :href="SOURCE.url" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ t('bootstrapPage.sourceLink') }}</a>
        </p>
        <ul class="mt-3 list-disc space-y-1 pl-5">
          <li v-for="limit in tList('bootstrapPage.limits')" :key="limit">{{ limit }}</li>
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
import { BLOCKS, DEFAULT_BLOCK, RUNS, historicalReturns, meanVol, runBootstrap, runNormal } from '../lib/bootstrap.js'
import { addMonths, quantile } from '../lib/projection.js'
import { fanOption } from '../lib/charts/simulationFan.js'
import { formatAmount, formatMonthYear, formatMonthYearTiny, formatNumber, percent } from '../lib/format.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { isChartVisible } from '../lib/hiddenCharts.js'

const { t } = useI18n()

const VIEWS = [
  { value: 'chart', label: t('chartUi.chart') },
  { value: 'table', label: t('chartUi.table') },
]
const blockLabel = (n) => t('bootstrapPage.years', { count: n }, n)
const BLOCK_OPTIONS = BLOCKS.map((n) => ({ value: String(n), label: blockLabel(n) }))

function load() {
  const prefs = { source: 'today', projection: null, block: DEFAULT_BLOCK }
  try {
    const saved = JSON.parse(readPreference('bootstrap') ?? 'null')
    if (saved && typeof saved === 'object') {
      if (PORTFOLIO_SOURCES.includes(saved.source)) prefs.source = saved.source
      if (saved.projection && typeof saved.projection === 'object') prefs.projection = saved.projection
      if (BLOCKS.includes(saved.block)) prefs.block = saved.block
    }
  } catch {
    // stockage indisponible ou illisible : valeurs par défaut
  }
  return prefs
}

const prefs = reactive(load())
const view = ref('chart')
watch(prefs, (value) => writePreference('bootstrap', JSON.stringify(value)), { deep: true })
const blockValue = computed({ get: () => String(prefs.block), set: (value) => (prefs.block = Number(value)) })

const { state, hint, name: sourceName, portfolio } = useTestedPortfolio(() => prefs.source)
const projection = useProjection(prefs, portfolio)

const pageState = computed(() => {
  if (state.value.status !== 'ready') return state.value
  if (!projection.ready.value || !prefs.projection) return { status: 'loading' }
  return state.value
})
const weights = computed(() => (pageState.value.status === 'ready' ? state.value.testable.weights : null))

/* ---------- Calculs ---------- */

const options = computed(() => ({
  ...projection.values.value,
  months: projection.months.value,
  goal: projection.goal.value?.amount ?? null,
}))
const result = computed(() => (weights.value ? runBootstrap(weights.value, { block: prefs.block, ...options.value }) : null))
const yearByYear = computed(() => (weights.value ? (prefs.block === 1 ? result.value : runBootstrap(weights.value, { block: 1, ...options.value })) : null))
const normal = computed(() => (weights.value ? runNormal(weights.value, options.value) : null))
const history = computed(() => (weights.value ? meanVol(historicalReturns(weights.value)) : { mean: 0, vol: 0 }))

/* ---------- Affichage ---------- */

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

const median = (run) => quantile(run.finals, 0.5)
const chance = (run) => (run.goalChance === null ? '–' : percent(run.goalChance))

const kpis = computed(() => {
  const r = result.value
  if (!r) return []
  const goal = projection.goal.value
  return [
    {
      label: t('bootstrapPage.kpi.chance'),
      value: chance(r),
      hint: goal ? t('bootstrapPage.kpi.chanceHint', { amount: formatAmount(goal.amount), date: goalDate.value, ever: percent(r.everChance) }) : t('bootstrapPage.kpi.noGoal'),
    },
    { label: t('bootstrapPage.kpi.median'), value: formatAmount(median(r)), hint: t('bootstrapPage.kpi.medianHint', { date: goalDate.value }) },
    {
      label: t('bootstrapPage.kpi.range'),
      value: formatAmount(quantile(r.finals, 0.1)),
      hint: t('bootstrapPage.kpi.rangeHint', { high: formatAmount(quantile(r.finals, 0.9)) }),
    },
    { label: t('bootstrapPage.kpi.normal'), value: chance(normal.value), hint: t('bootstrapPage.kpi.normalHint') },
  ]
})

const compared = computed(() => [
  { key: 'block', name: t('bootstrapPage.compare.blocks', { block: blockLabel(prefs.block) }), run: result.value },
  { key: 'single', name: t('bootstrapPage.compare.single'), run: yearByYear.value },
  { key: 'normal', name: t('bootstrapPage.compare.normal'), run: normal.value },
])

const compareRows = computed(() => {
  if (!result.value) return []
  const row = (key, cell) => ({ label: t(`bootstrapPage.compare.rows.${key}`, { date: goalDate.value }), cells: compared.value.map((col) => cell(col.run)) })
  return [
    row('chance', chance),
    row('p10', (run) => formatAmount(quantile(run.finals, 0.1))),
    row('median', (run) => formatAmount(median(run))),
    row('p90', (run) => formatAmount(quantile(run.finals, 0.9))),
    row('reach', (run) => (run.medianReachMonth === null ? '–' : formatMonthYear(dateAt(run.medianReachMonth)))),
  ]
})

const table = computed(() => ({
  columns: [t('bootstrapPage.chart.date'), t('simulation.p10'), t('simulation.p25'), t('simulation.median'), t('simulation.p75'), t('simulation.p90')],
  numeric: [false, true, true, true, true, true],
  rows: points.value.map((point) => [point.title, ...point.values.map((value) => formatAmount(value))]),
}))

const summary = computed(() => {
  const r = result.value
  if (!r) return ''
  return t('bootstrapPage.chart.summary', { name: sourceName.value, median: formatAmount(median(r)), date: goalDate.value, chance: chance(r) })
})
</script>
