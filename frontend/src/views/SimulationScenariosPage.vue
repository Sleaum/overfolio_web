<!--
  Page « Scenarios » de la rubrique Simulation (/simulation/scenarios, menu à gauche : SimulationLayout.vue) : trois
  projections sans hasard (pessimiste, centrale, optimiste) de ton patrimoine jusqu'à ton objectif, avec un rendement
  fixe par classe d'actifs, modifiable, et tes versements. Portefeuille testé : composables/useTestedPortfolio.js ;
  départ, versement et objectif : composables/useProjection.js. Calculs : lib/scenarios.js et lib/projection.js ;
  graphique : lib/charts/scenarios.js. Montants avec formatAmount (masqués par Privacy). Choix gardés par le
  navigateur (lib/preferences.js, « scenarios »).
-->
<template>
  <div>
    <header class="max-w-3xl">
      <p class="text-sm font-semibold text-ink-3">{{ MENU_NAMES.scenarios }}</p>
      <h1 class="mt-1 text-h2 text-ink">{{ t('simMethods.scenarios.title') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('scenariosPage.lead') }}</p>
    </header>

    <!-- Portefeuille, départ, versement, objectif -->
    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-reglages">
      <h2 id="titre-reglages" class="sr-only">{{ t('projectionInputs.legend') }}</h2>
      <PortfolioPicker id="sc-source" v-model="prefs.source" :hint="hint" />
      <ProjectionSettings v-if="prefs.projection" id="sc" class="mt-6" :settings="prefs.projection" :hints="projection.hints.value" @reset="projection.reset" />
    </section>

    <PortfolioUnavailable v-if="pageState.status !== 'ready'" class="mt-8" :state="pageState" @fallback="prefs.source = FALLBACK_SOURCE" />

    <template v-else>
      <!-- Un repère par scénario -->
      <section aria-labelledby="titre-reperes" class="mt-8">
        <h2 id="titre-reperes" class="sr-only">{{ t('scenariosPage.results') }}</h2>
        <dl class="grid gap-4 sm:grid-cols-3">
          <div v-for="kpi in kpis" :key="kpi.key" class="rounded-xl border border-line bg-paper p-5 shadow-soft">
            <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
            <dd class="mt-1 text-2xl font-bold tabular-nums text-ink">{{ kpi.value }}</dd>
            <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
          </div>
        </dl>
      </section>

      <!-- Courbes -->
      <!-- Carte masquable pour tous par le propriétaire (rubrique Visibility, lib/hiddenCharts.js) -->
      <section v-if="isChartVisible('simulation-scenarios-curves')" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-courbes">
        <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0">
            <h2 id="titre-courbes" class="text-h3 text-ink">{{ t('scenariosPage.chart.title') }}</h2>
            <p class="mt-1 text-ink-2">{{ t('scenariosPage.chart.note') }}</p>
          </div>
          <SegmentedControl v-model="view" :options="VIEWS" :label="t('chartUi.display')" />
        </header>
        <div class="p-4 sm:p-6">
          <DataTableView v-if="view === 'table'" :columns="table.columns" :rows="table.rows" :numeric="table.numeric" :caption="t('scenariosPage.chart.title')" />
          <BaseChart v-else :option="option" :height="400" :min-width="480" :label="summary" />
        </div>
      </section>

      <!-- Rendements par classe d'actifs -->
      <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-rendements">
        <header class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0 max-w-2xl">
            <h2 id="titre-rendements" class="text-h3 text-ink">{{ t('scenariosPage.returns.title') }}</h2>
            <p class="mt-1 text-ink-2">{{ t('scenariosPage.returns.note', { years: windowLength }) }}</p>
          </div>
          <AppButton variant="secondary" size="sm" @click="prefs.returns = {}">{{ t('scenariosPage.returns.reset') }}</AppButton>
        </header>
        <div class="overflow-x-auto p-4 sm:p-6">
          <table class="w-full min-w-[560px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('scenariosPage.returns.class') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('scenariosPage.returns.share') }}</th>
                <th v-for="key in SCENARIOS" :key="key" scope="col" class="py-2 pr-4 text-right font-medium">{{ t(`scenariosPage.names.${key}`) }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in tested.classes" :key="row.cls" class="border-b border-line">
                <th scope="row" class="py-2 pr-4 font-medium text-ink">
                  {{ t(`modelsPage.classes.${row.cls}`) }}
                  <span v-if="row.proxy" class="ml-1 rounded-md border border-line bg-wash px-1.5 py-0.5 text-xs font-normal text-ink-3">{{ t('testedPortfolio.proxy') }}</span>
                </th>
                <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ percent(row.share) }}</td>
                <td v-for="key in SCENARIOS" :key="key" class="py-2 pr-4 text-right">
                  <span class="inline-flex items-center gap-1">
                    <input
                      :value="cell(key, row.cls)"
                      type="number"
                      step="0.1"
                      inputmode="decimal"
                      :aria-label="t('scenariosPage.returns.cell', { scenario: t(`scenariosPage.names.${key}`), cls: t(`modelsPage.classes.${row.cls}`) })"
                      class="w-20 rounded-md border border-line-strong bg-paper px-2 py-1 text-right tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      @change="setCell(key, row.cls, $event.target.value)"
                    />
                    <span class="text-ink-2" aria-hidden="true">%</span>
                  </span>
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" class="pt-3 pr-4 font-semibold text-ink">{{ t('scenariosPage.returns.portfolio') }}</th>
                <td class="pt-3 pr-4 text-right tabular-nums text-ink-2">{{ percent(1) }}</td>
                <td v-for="run in runs" :key="run.key" class="pt-3 pr-6 text-right font-semibold tabular-nums text-ink">{{ percent(run.rate) }}</td>
              </tr>
            </tfoot>
          </table>
          <p class="mt-4 max-w-3xl text-sm text-ink-2">{{ t('scenariosPage.returns.portfolioNote') }}</p>
          <p v-if="tested.excluded > 0.0005" class="mt-4 text-sm text-ink-2">{{ t('scenariosPage.excluded', { share: percent(tested.excluded) }) }}</p>
          <p v-if="tested.classes.some((row) => row.proxy)" class="mt-2 text-sm text-ink-3">{{ t('testedPortfolio.proxyHelp') }}</p>
        </div>
      </section>

      <!-- Source et limites -->
      <section class="mt-8 max-w-3xl text-ink-2" aria-labelledby="titre-limites">
        <h2 id="titre-limites" class="text-h3 text-ink">{{ t('scenariosPage.limitsTitle') }}</h2>
        <p class="mt-3">
          {{ t('scenariosPage.sourceText', { name: SOURCE.name }) }}
          <a :href="SOURCE.url" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ t('scenariosPage.sourceLink') }}</a>
        </p>
        <ul class="mt-3 list-disc space-y-1 pl-5">
          <li v-for="limit in tList('scenariosPage.limits')" :key="limit">{{ limit }}</li>
        </ul>
        <p class="mt-4 text-sm">{{ t('scenariosPage.notAdvice') }}</p>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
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
import { addMonths } from '../lib/projection.js'
import { SCENARIOS, defaultReturns, runScenarios, windowYears } from '../lib/scenarios.js'
import { scenariosOption } from '../lib/charts/scenarios.js'
import { formatAmount, formatMonthYear, percent } from '../lib/format.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { isChartVisible } from '../lib/hiddenCharts.js'

const { t } = useI18n()

const VIEWS = [
  { value: 'chart', label: t('chartUi.chart') },
  { value: 'table', label: t('chartUi.table') },
]

/* ---------- Choix retenus par le navigateur ---------- */

function load() {
  const prefs = { source: 'today', projection: null, returns: {} }
  try {
    const saved = JSON.parse(readPreference('scenarios') ?? 'null')
    if (saved && typeof saved === 'object') {
      if (PORTFOLIO_SOURCES.includes(saved.source)) prefs.source = saved.source
      if (saved.projection && typeof saved.projection === 'object') prefs.projection = saved.projection
      if (saved.returns && typeof saved.returns === 'object') prefs.returns = saved.returns
    }
  } catch {
    // stockage indisponible ou illisible : valeurs par défaut
  }
  return prefs
}

const prefs = reactive(load())
const view = ref('chart')
watch(prefs, (value) => writePreference('scenarios', JSON.stringify(value)), { deep: true })

/* ---------- Portefeuille, départ, objectif ---------- */

const { state, hint, name: sourceName, portfolio } = useTestedPortfolio(() => prefs.source)
const projection = useProjection(prefs, portfolio)

const pageState = computed(() => {
  if (state.value.status !== 'ready') return state.value
  if (!projection.ready.value || !prefs.projection) return { status: 'loading' }
  return state.value
})
const tested = computed(() => (state.value.status === 'ready' ? state.value.testable : { classes: [], excluded: 0 }))

/* ---------- Rendements ---------- */

const windowLength = computed(() => windowYears(projection.months.value))
const defaults = computed(() => defaultReturns(tested.value.classes.map((row) => row.cls), windowLength.value))

/** Rendement affiché d'une case : celui que tu as saisi, sinon celui proposé (en %). */
const cell = (scenario, cls) => prefs.returns[scenario]?.[cls] ?? defaults.value[scenario][cls]

function setCell(scenario, cls, raw) {
  const value = Number(raw)
  const next = { ...(prefs.returns[scenario] ?? {}) }
  if (raw === '' || !Number.isFinite(value)) delete next[cls]
  else next[cls] = Math.max(-50, Math.min(50, value))
  prefs.returns = { ...prefs.returns, [scenario]: next }
}

const runs = computed(() => {
  if (pageState.value.status !== 'ready') return []
  const goal = projection.goal.value
  return runScenarios(tested.value, prefs.returns, {
    ...projection.values.value,
    months: projection.months.value,
    goal: goal?.amount ?? null,
  }).map((run) => ({ ...run, name: t(`scenariosPage.names.${run.key}`) }))
})

/* ---------- Affichage ---------- */

const startDate = computed(() => projection.startDate.value)
const dateAt = (month) => addMonths(startDate.value, month)
const points = computed(() => [0, ...(runs.value[0]?.checkpoints.map((point) => point.month) ?? [])])
const labels = computed(() => points.value.map((month) => (month === 0 ? t('projectionInputs.today') : dateAt(month).slice(0, 4))))
const titles = computed(() => points.value.map((month) => (month === 0 ? t('projectionInputs.today') : formatMonthYear(dateAt(month)))))

const goalPoint = computed(() => {
  const goal = projection.goal.value
  if (!goal) return null
  const index = points.value.indexOf(goal.months)
  return index < 0 ? null : { index, amount: goal.amount, name: t('projectionInputs.goal') }
})

const series = computed(() =>
  runs.value.map((run) => ({ key: run.key, name: run.name, values: [projection.values.value.start, ...run.checkpoints.map((point) => point.value)] })),
)

const option = computed(() => scenariosOption(labels.value, titles.value, series.value, goalPoint.value))

const reachText = (run) => {
  const goal = projection.goal.value
  if (!goal) return t('scenariosPage.kpi.noGoal')
  if (run.reached === null) return t('scenariosPage.kpi.notReached', { date: formatMonthYear(goal.iso) })
  return run.reached === 0 ? t('scenariosPage.kpi.already') : t('scenariosPage.kpi.reached', { date: formatMonthYear(dateAt(run.reached)) })
}

const kpis = computed(() =>
  runs.value.map((run) => ({
    key: run.key,
    label: t('scenariosPage.kpi.label', { name: run.name, rate: percent(run.rate) }),
    value: formatAmount(run.final),
    hint: reachText(run),
  })),
)

const table = computed(() => ({
  columns: [t('scenariosPage.chart.date'), ...series.value.map((run) => run.name)],
  numeric: [false, true, true, true],
  rows: titles.value.map((title, i) => [title, ...series.value.map((run) => formatAmount(run.values[i]))]),
}))

const summary = computed(() => {
  const central = runs.value.find((run) => run.key === 'central')
  if (!central) return ''
  return t('scenariosPage.chart.summary', { name: sourceName.value, value: formatAmount(central.final), reach: reachText(central) })
})
</script>
