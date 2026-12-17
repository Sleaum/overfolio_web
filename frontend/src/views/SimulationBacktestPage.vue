<!--
  Page « Backtesting » de la rubrique Simulation (/simulation/backtesting, menu à gauche : SimulationLayout.vue) :
  rejoue une répartition sur les rendements annuels historiques du marché américain (1928 à aujourd'hui,
  lib/backtestData.js), avec rééquilibrage chaque année, et la compare au 100 % actions et au 60/40.
  Portefeuille testé, au choix : ta répartition d'aujourd'hui (table portfolio, actifs bruts), ta cible de
  Models > Target (profil), ou un portefeuille modèle de Models > Classic. Calculs : lib/backtest.js ;
  graphique : lib/charts/backtest.js. Choix retenus par le navigateur (lib/preferences.js, « backtest »).
  Valeurs en base 100 (100 investis au départ), pas en montants : rien à masquer avec le bouton Privacy.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <p class="text-sm font-semibold text-ink-3">{{ MENU_NAMES.backtest }}</p>
      <h1 class="mt-1 text-h2 text-ink">{{ t('simMethods.backtest.title') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('backtestPage.lead') }}</p>
    </header>

    <!-- Choix : portefeuille et période -->
    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-reglages">
      <h2 id="titre-reglages" class="sr-only">{{ t('backtestPage.settings') }}</h2>
      <div class="grid gap-x-6 gap-y-5 lg:grid-cols-[minmax(0,1fr)_auto]">
        <PortfolioPicker id="bt-source" v-model="prefs.source" :hint="sourceHint" />

        <fieldset>
          <legend class="block text-sm font-medium text-ink">{{ t('backtestPage.period.label') }}</legend>
          <div class="mt-1 flex flex-wrap items-center gap-2">
            <label for="bt-from" class="sr-only">{{ t('backtestPage.period.from') }}</label>
            <AppSelect id="bt-from" v-model="prefs.from">
              <option v-for="year in YEARS" :key="year" :value="year">{{ year }}</option>
            </AppSelect>
            <span class="text-ink-2" aria-hidden="true">–</span>
            <label for="bt-to" class="sr-only">{{ t('backtestPage.period.to') }}</label>
            <AppSelect id="bt-to" v-model="prefs.to">
              <option v-for="year in YEARS" :key="year" :value="year" :disabled="year < prefs.from">{{ year }}</option>
            </AppSelect>
          </div>
          <div class="mt-2 flex flex-wrap gap-2">
            <button
              v-for="(range, key) in PRESETS"
              :key="key"
              type="button"
              :aria-pressed="range[0] === period.from && range[1] === period.to"
              class="rounded-md border px-2.5 py-1 text-sm transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              :class="range[0] === period.from && range[1] === period.to ? 'border-accent bg-accent-wash text-ink' : 'border-line-strong text-ink-2 hover:text-ink'"
              @click="setPeriod(range)"
            >
              {{ t(`backtestPage.period.presets.${key}`, { year: range[0] }) }}
            </button>
          </div>
        </fieldset>
      </div>
    </section>

    <!-- Portefeuille indisponible : feuille illisible, pas de cible, rien de testable -->
    <PortfolioUnavailable v-if="state.status !== 'ready'" class="mt-8" :state="state" @fallback="prefs.source = FALLBACK_SOURCE" />

    <template v-else-if="result">
      <!-- Repères du portefeuille testé -->
      <section aria-labelledby="titre-reperes" class="mt-8">
        <h2 id="titre-reperes" class="sr-only">{{ t('backtestPage.results') }}</h2>
        <dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="kpi in kpis" :key="kpi.label" class="rounded-xl border border-line bg-paper p-5 shadow-soft">
            <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
            <dd class="mt-1 text-2xl font-bold tabular-nums" :class="kpi.tone || 'text-ink'">{{ kpi.value }}</dd>
            <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
          </div>
        </dl>
      </section>

      <!-- Courbes -->
      <!-- Carte masquable pour tous par le propriétaire (page Simulation visibility, lib/hiddenCharts.js) -->
      <section v-if="isChartVisible('simulation-backtest-curves')" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-courbes">
        <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0">
            <h2 id="titre-courbes" class="text-h3 text-ink">
              {{ prefs.metric === 'value' ? t('backtestPage.chart.valueTitle', { year: period.from }) : t('backtestPage.chart.drawdownTitle') }}
            </h2>
            <p class="mt-1 text-ink-2">
              {{ prefs.metric === 'value' ? t('backtestPage.chart.valueNote') : t('backtestPage.chart.drawdownNote') }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-3">
            <SegmentedControl v-model="prefs.metric" :options="METRICS" :label="t('backtestPage.chart.metric')" />
            <SegmentedControl v-model="view" :options="VIEWS" :label="t('chartUi.display')" />
          </div>
        </header>
        <div class="p-4 sm:p-6">
          <DataTableView v-if="view === 'table'" :columns="table.columns" :rows="table.rows" :numeric="table.numeric" :caption="t('backtestPage.chart.tableCaption')" />
          <BaseChart v-else :option="option" :height="420" :min-width="560" :label="summary" />
          <div v-if="prefs.metric === 'value' && view === 'chart'" class="mt-4 flex items-start gap-3">
            <input id="bt-log" v-model="prefs.log" type="checkbox" class="mt-1 h-4 w-4 accent-accent" />
            <label for="bt-log" class="text-sm text-ink">
              {{ t('backtestPage.chart.log') }}
              <span class="block text-ink-3">{{ t('backtestPage.chart.logHint') }}</span>
            </label>
          </div>
        </div>
      </section>

      <!-- Comparaison -->
      <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-comparaison">
        <header class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-comparaison" class="text-h3 text-ink">{{ t('backtestPage.compare.title') }}</h2>
          <p class="mt-1 text-ink-2">{{ t('backtestPage.compare.note', { from: period.from, to: period.to, count: years }, years) }}</p>
        </header>
        <div class="overflow-x-auto p-4 sm:p-6">
          <table class="w-full min-w-[560px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('backtestPage.compare.measure') }}</th>
                <th v-for="run in namedRuns" :key="run.key" scope="col" class="py-2 pr-4 text-right font-medium" :class="run.key === 'portfolio' ? 'text-ink' : ''">
                  {{ run.name }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in comparison" :key="row.label" class="border-b border-line last:border-0">
                <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ row.label }}</th>
                <td v-for="(cell, i) in row.cells" :key="i" class="py-2 pr-4 text-right tabular-nums" :class="i === 0 ? 'font-semibold text-ink' : 'text-ink-2'">
                  {{ cell }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Répartition testée -->
      <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-repartition">
        <header class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-repartition" class="text-h3 text-ink">{{ t('backtestPage.composition.title') }}</h2>
          <p class="mt-1 text-ink-2">{{ t('backtestPage.composition.note') }}</p>
        </header>
        <div class="overflow-x-auto p-4 sm:p-6">
          <table class="w-full min-w-[560px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('backtestPage.composition.class') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('backtestPage.composition.share') }}</th>
                <th scope="col" class="py-2 font-medium">{{ t('backtestPage.composition.series') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in state.testable.classes" :key="row.cls" class="border-b border-line last:border-0">
                <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ t(`modelsPage.classes.${row.cls}`) }}</th>
                <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ percent(row.share) }}</td>
                <td class="py-2 text-ink-2">
                  {{ t(`testedPortfolio.series.${row.series}`) }}
                  <span v-if="row.proxy" class="ml-2 rounded-md border border-line bg-wash px-1.5 py-0.5 text-xs text-ink-3">{{ t('testedPortfolio.proxy') }}</span>
                </td>
              </tr>
            </tbody>
          </table>
          <p v-if="state.testable.excluded > 0.0005" class="mt-4 text-sm text-ink-2">
            {{ t('testedPortfolio.excluded', { share: percent(state.testable.excluded) }) }}
          </p>
          <p v-if="state.testable.classes.some((row) => row.proxy)" class="mt-2 text-sm text-ink-3">{{ t('testedPortfolio.proxyHelp') }}</p>
        </div>
      </section>

      <!-- Source et limites -->
      <section class="mt-8 max-w-3xl text-ink-2" aria-labelledby="titre-limites">
        <h2 id="titre-limites" class="text-h3 text-ink">{{ t('backtestPage.limitsTitle') }}</h2>
        <p class="mt-3">
          {{ t('backtestPage.sourceText', { name: SOURCE.name, date: sourceDate }) }}
          <a :href="SOURCE.url" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ t('backtestPage.sourceLink') }}</a>
        </p>
        <ul class="mt-3 list-disc space-y-1 pl-5">
          <li v-for="limit in tList('backtestPage.limits')" :key="limit">{{ limit }}</li>
        </ul>
        <p class="mt-4 text-sm">{{ t('backtestPage.notAdvice') }}</p>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AppSelect from '../components/ui/AppSelect.vue'
import { useI18n } from 'vue-i18n'
import SegmentedControl from '../components/ui/SegmentedControl.vue'
import BaseChart from '../components/charts/BaseChart.vue'
import DataTableView from '../components/charts/DataTableView.vue'
import PortfolioPicker from '../components/simulation/PortfolioPicker.vue'
import PortfolioUnavailable from '../components/simulation/PortfolioUnavailable.vue'
import { FALLBACK_SOURCE, PORTFOLIO_SOURCES, useTestedPortfolio } from '../composables/useTestedPortfolio.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { tList } from '../i18n/index.js'
import { LAST_YEAR, SOURCE, YEARS } from '../lib/backtestData.js'
import { PRESETS, clampPeriod, runBacktest } from '../lib/backtest.js'
import { backtestOption } from '../lib/charts/backtest.js'
import { formatMonthYear, formatNumber, percent } from '../lib/format.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { isChartVisible } from '../lib/hiddenCharts.js'

const { t } = useI18n()

const METRICS = [
  { value: 'value', label: t('backtestPage.chart.metrics.value') },
  { value: 'drawdown', label: t('backtestPage.chart.metrics.drawdown') },
]
const VIEWS = [
  { value: 'chart', label: t('chartUi.chart') },
  { value: 'table', label: t('chartUi.table') },
]
const sourceDate = formatMonthYear(Date.parse(`${SOURCE.updated}-01T00:00:00Z`))

/* ---------- Choix retenus par le navigateur ---------- */

const DEFAULTS = { source: 'today', from: 1970, to: LAST_YEAR, metric: 'value', log: true }

function load() {
  try {
    const saved = JSON.parse(readPreference('backtest') ?? 'null')
    if (saved && typeof saved === 'object') {
      const merged = { ...DEFAULTS, ...saved }
      if (!PORTFOLIO_SOURCES.includes(merged.source)) merged.source = DEFAULTS.source
      if (!['value', 'drawdown'].includes(merged.metric)) merged.metric = DEFAULTS.metric
      return { ...merged, ...clampPeriod(merged.from, merged.to), log: Boolean(merged.log) }
    }
  } catch {
    // stockage indisponible ou illisible : valeurs par défaut
  }
  return { ...DEFAULTS }
}

const prefs = reactive(load())
const view = ref('chart')
const period = computed(() => clampPeriod(prefs.from, prefs.to))
const years = computed(() => period.value.to - period.value.from + 1)

watch(
  () => prefs.from,
  (from) => {
    if (prefs.to < from) prefs.to = from
  },
)
watch(prefs, (value) => writePreference('backtest', JSON.stringify(value)), { deep: true })

function setPeriod([from, to]) {
  prefs.from = from
  prefs.to = to
}

/* ---------- Portefeuille testé ---------- */

const { state, name: sourceName, hint: sourceHint } = useTestedPortfolio(() => prefs.source)

/* ---------- Calcul et affichage ---------- */

const result = computed(() => (state.value.status === 'ready' ? runBacktest(state.value.testable.weights, period.value.from, period.value.to) : null))

const namedRuns = computed(() =>
  (result.value?.runs ?? []).map((run) => ({ ...run, name: run.key === 'portfolio' ? sourceName.value : t(`backtestPage.runs.${run.key}`) })),
)
const mine = computed(() => result.value?.runs[0]?.stats ?? null)

const startLabel = computed(() => t('backtestPage.startOf', { year: period.value.from }))
/** Date d'un point : « début 1970 » pour le départ, « fin 1974 » ensuite. */
const pointLabel = (year) => (year < period.value.from ? startLabel.value : t('backtestPage.chart.endOf', { year }))

function drawdownHint(s) {
  const d = s.drawdown
  if (!(d.depth < 0)) return t('backtestPage.kpi.noDrawdown')
  const base = { peak: pointLabel(d.peakYear), trough: d.troughYear }
  return d.recoveryYear === null
    ? t('backtestPage.kpi.drawdownOpen', { ...base, to: period.value.to })
    : t('backtestPage.kpi.drawdownBack', { ...base, recovery: d.recoveryYear, count: d.years }, d.years)
}

const kpis = computed(() => {
  const s = mine.value
  if (!s) return []
  return [
    {
      label: t('backtestPage.kpi.cagr'),
      value: percent(s.cagr),
      hint: t('backtestPage.kpi.cagrHint', { from: period.value.from, to: period.value.to, value: formatNumber(Math.round(s.final)) }),
      tone: s.cagr < 0 ? 'text-danger' : '',
    },
    { label: t('backtestPage.kpi.volatility'), value: s.volatility === null ? '–' : percent(s.volatility), hint: t('backtestPage.kpi.volatilityHint') },
    { label: t('backtestPage.kpi.worst'), value: percent(s.worst.r), hint: t('backtestPage.kpi.worstHint', { year: s.worst.year }), tone: s.worst.r < 0 ? 'text-danger' : '' },
    { label: t('backtestPage.kpi.drawdown'), value: percent(Math.min(0, s.drawdown.depth)), hint: drawdownHint(s), tone: s.drawdown.depth < 0 ? 'text-danger' : '' },
  ]
})

const recovery = (s) => {
  if (!(s.drawdown.depth < 0)) return '–'
  return s.drawdown.years === null ? t('backtestPage.compare.notYet') : t('backtestPage.compare.yearsCount', { count: s.drawdown.years }, s.drawdown.years)
}
const withYear = (point) => t('backtestPage.compare.withYear', { value: percent(point.r), year: point.year })

const comparison = computed(() => {
  const all = namedRuns.value.map((run) => run.stats)
  if (!all.length || all.some((s) => !s)) return []
  const row = (key, cell) => ({ label: t(`backtestPage.compare.rows.${key}`), cells: all.map(cell) })
  return [
    row('cagr', (s) => percent(s.cagr)),
    row('mean', (s) => percent(s.mean)),
    row('volatility', (s) => (s.volatility === null ? '–' : percent(s.volatility))),
    row('best', (s) => withYear(s.best)),
    row('worst', (s) => withYear(s.worst)),
    row('negativeYears', (s) => t('backtestPage.compare.outOf', { count: s.negativeYears, total: s.years })),
    row('drawdown', (s) => (s.drawdown.depth < 0 ? percent(s.drawdown.depth) : '–')),
    row('recovery', recovery),
    row('final', (s) => formatNumber(Math.round(s.final))),
  ]
})

const option = computed(() =>
  backtestOption(namedRuns.value, { metric: prefs.metric, log: prefs.log, startLabel: startLabel.value }),
)

const table = computed(() => {
  const runs = namedRuns.value
  const points = runs[0]?.points ?? []
  const cell = (point) => (prefs.metric === 'value' ? formatNumber(Math.round(point.value)) : percent(point.drawdown))
  return {
    columns: [t('backtestPage.chart.date'), ...runs.map((run) => run.name)],
    numeric: [false, ...runs.map(() => true)],
    rows: points.map((point, i) => [pointLabel(point.year), ...runs.map((run) => cell(run.points[i]))]),
  }
})

const summary = computed(() => {
  const runs = namedRuns.value
  if (!runs.length || !mine.value) return ''
  return t('backtestPage.chart.summary', {
    name: runs[0].name,
    from: period.value.from,
    to: period.value.to,
    value: formatNumber(Math.round(mine.value.final)),
    stocks: formatNumber(Math.round(runs[1].stats.final)),
    sixtyForty: formatNumber(Math.round(runs[2].stats.final)),
  })
})
</script>
