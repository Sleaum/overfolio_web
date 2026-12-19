<!--
  Page « Parametric » de la rubrique Simulation (/simulation/parametric, menu à gauche : SimulationLayout.vue) : mesures
  calculées par des formules, sans tirage au hasard. Value-at-Risk et perte moyenne au-delà (CVaR) à 95 % et 99 %, sur
  un mois et sur un an ; frontière efficiente de Markowitz et place de ton portefeuille ; frontière avec un actif
  diversifiant (components/models/DiversifierFrontier.vue) ; rendements, volatilités et corrélations utilisés. Portefeuille testé : composables/useTestedPortfolio.js. Calculs : lib/parametric.js ;
  graphique : lib/charts/parametric.js. Montants avec formatAmount (masqués par Privacy). Choix gardés par le
  navigateur (lib/preferences.js, « parametric »).
-->
<template>
  <div>
    <header class="max-w-3xl">
      <p class="text-sm font-semibold text-ink-3">{{ MENU_NAMES.parametric }}</p>
      <h1 class="mt-1 text-h2 text-ink">{{ t('simMethods.parametric.title') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('parametricPage.lead') }}</p>
    </header>

    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-reglages">
      <h2 id="titre-reglages" class="sr-only">{{ t('parametricPage.settings') }}</h2>
      <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <PortfolioPicker id="pa-source" v-model="prefs.source" :hint="hint" class="min-w-0 flex-1" />
        <div>
          <p class="text-sm font-medium text-ink">{{ t('parametricPage.period') }}</p>
          <SegmentedControl v-model="prefs.period" class="mt-1" :options="PERIODS" :label="t('parametricPage.period')" />
        </div>
      </div>
    </section>

    <PortfolioUnavailable v-if="state.status !== 'ready'" class="mt-8" :state="state" @fallback="prefs.source = FALLBACK_SOURCE" />

    <template v-else>
      <section aria-labelledby="titre-reperes" class="mt-8">
        <h2 id="titre-reperes" class="sr-only">{{ t('parametricPage.results') }}</h2>
        <dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div v-for="kpi in kpis" :key="kpi.label" class="rounded-xl border border-line bg-paper p-5 shadow-soft">
            <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
            <dd class="mt-1 text-2xl font-bold tabular-nums" :class="kpi.danger ? 'text-danger' : 'text-ink'">{{ kpi.value }}</dd>
            <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
          </div>
        </dl>
      </section>

      <!-- Value-at-Risk -->
      <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-var">
        <header class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-var" class="text-h3 text-ink">{{ t('parametricPage.var.title') }}</h2>
          <p class="mt-1 max-w-3xl text-ink-2">{{ t('parametricPage.var.note') }}</p>
        </header>
        <div class="overflow-x-auto p-4 sm:p-6">
          <table class="w-full min-w-[560px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('parametricPage.var.horizon') }}</th>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('parametricPage.var.level') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('parametricPage.var.var') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('parametricPage.var.amount') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('parametricPage.var.cvar') }}</th>
                <th scope="col" class="py-2 text-right font-medium">{{ t('parametricPage.var.amount') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in varRows" :key="row.key" class="border-b border-line last:border-0">
                <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ row.horizon }}</th>
                <td class="py-2 pr-4 text-ink-2">{{ row.level }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ loss(row.var) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ money(row.var) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ loss(row.cvar) }}</td>
                <td class="py-2 text-right tabular-nums text-ink">{{ money(row.cvar) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-4 text-sm text-ink-3">{{ amount === null ? t('parametricPage.var.noAmount') : t('parametricPage.var.amountNote', { amount: formatAmount(amount) }) }}</p>
        </div>
      </section>

      <!-- Frontière efficiente -->
      <!-- Carte masquable pour tous par le propriétaire (rubrique Visibility, lib/hiddenCharts.js) -->
      <section v-if="isChartVisible('simulation-parametric-frontier')" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-frontiere">
        <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0 max-w-3xl">
            <h2 id="titre-frontiere" class="text-h3 text-ink">{{ t('parametricPage.frontier.title') }}</h2>
            <p class="mt-1 text-ink-2">{{ t('parametricPage.frontier.note') }}</p>
          </div>
          <SegmentedControl v-model="view" :options="VIEWS" :label="t('chartUi.display')" />
        </header>
        <div class="p-4 sm:p-6">
          <DataTableView v-if="view === 'table'" :columns="curveTable.columns" :rows="curveTable.rows" :numeric="[true, true]" :caption="t('parametricPage.frontier.title')" />
          <BaseChart v-else :option="option" :height="420" :min-width="480" :label="summary" />
        </div>
        <div class="overflow-x-auto border-t border-line p-4 sm:p-6">
          <h3 class="font-semibold text-ink">{{ t('parametricPage.frontier.allocations') }}</h3>
          <table class="mt-3 w-full min-w-[640px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('parametricPage.stats.series') }}</th>
                <th v-for="col in allocations" :key="col.key" scope="col" class="py-2 pr-4 text-right font-medium" :class="col.key === 'mine' ? 'text-ink' : ''">{{ col.name }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(series, i) in PARAM_SERIES" :key="series" class="border-b border-line">
                <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ t(`testedPortfolio.series.${series}`) }}</th>
                <td v-for="col in allocations" :key="col.key" class="py-2 pr-4 text-right tabular-nums" :class="col.key === 'mine' ? 'font-semibold text-ink' : 'text-ink-2'">
                  {{ col.w ? percent(col.w[i]) : '–' }}
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr v-for="measure in ['mean', 'vol']" :key="measure">
                <th scope="row" class="pt-2 pr-4 font-semibold text-ink">{{ t(`parametricPage.stats.${measure}`) }}</th>
                <td v-for="col in allocations" :key="col.key" class="pt-2 pr-4 text-right font-semibold tabular-nums text-ink">{{ col.w ? percent(col[measure]) : '–' }}</td>
              </tr>
            </tfoot>
          </table>
          <p class="mt-4 text-sm text-ink-3">{{ t('parametricPage.frontier.allocationsNote') }}</p>
        </div>
      </section>

      <!-- Frontière avec un actif diversifiant : ton portefeuille et un actif ajouté (or, bitcoin…), choisi par onglet
           (components/models/DiversifierFrontier.vue ; venue de Charts > Volatility), juste après la frontière efficiente -->
      <DiversifierFrontier />

      <!-- Paramètres -->
      <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-parametres">
        <header class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-parametres" class="text-h3 text-ink">{{ t('parametricPage.stats.title') }}</h2>
          <p class="mt-1 text-ink-2">{{ t('parametricPage.stats.note', { from: range[0], to: range[1], count: stats.years }) }}</p>
        </header>
        <div class="overflow-x-auto p-4 sm:p-6">
          <table class="w-full min-w-[720px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('parametricPage.stats.series') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('parametricPage.stats.mean') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('parametricPage.stats.vol') }}</th>
                <th v-for="series in PARAM_SERIES" :key="series" scope="col" class="py-2 pr-2 text-right font-medium">{{ t(`parametricPage.short.${series}`) }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(series, i) in PARAM_SERIES" :key="series" class="border-b border-line last:border-0">
                <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ t(`testedPortfolio.series.${series}`) }}</th>
                <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ percent(stats.mean[i]) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ percent(stats.vol[i]) }}</td>
                <td v-for="(c, j) in stats.corr[i]" :key="j" class="py-2 pr-2 text-right tabular-nums" :class="i === j ? 'text-ink-3' : 'text-ink-2'">{{ formatDecimal2(c) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-4 text-sm text-ink-3">{{ t('parametricPage.stats.corrNote') }}</p>
        </div>
      </section>

      <section class="mt-8 max-w-3xl text-ink-2" aria-labelledby="titre-limites">
        <h2 id="titre-limites" class="text-h3 text-ink">{{ t('parametricPage.limitsTitle') }}</h2>
        <p class="mt-3">
          {{ t('parametricPage.sourceText', { name: SOURCE.name }) }}
          <a :href="SOURCE.url" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ t('parametricPage.sourceLink') }}</a>
        </p>
        <ul class="mt-3 list-disc space-y-1 pl-5">
          <li v-for="limit in tList('parametricPage.limits')" :key="limit">{{ limit }}</li>
        </ul>
        <p class="mt-4 text-sm">{{ t('parametricPage.notAdvice') }}</p>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import DiversifierFrontier from '../components/models/DiversifierFrontier.vue'
import { useI18n } from 'vue-i18n'
import SegmentedControl from '../components/ui/SegmentedControl.vue'
import BaseChart from '../components/charts/BaseChart.vue'
import DataTableView from '../components/charts/DataTableView.vue'
import PortfolioPicker from '../components/simulation/PortfolioPicker.vue'
import PortfolioUnavailable from '../components/simulation/PortfolioUnavailable.vue'
import { FALLBACK_SOURCE, PORTFOLIO_SOURCES, useTestedPortfolio } from '../composables/useTestedPortfolio.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { tList } from '../i18n/index.js'
import { SOURCE } from '../lib/backtestData.js'
import { PRESETS } from '../lib/backtest.js'
import { LEVELS, PARAM_SERIES, frontier, minVariance, portfolioStats, sameReturn, sameRisk, seriesStats, toVector, valueAtRisk } from '../lib/parametric.js'
import { frontierOption } from '../lib/charts/parametric.js'
import { formatAmount, formatAmountChange, formatChange, formatDecimal2, percent } from '../lib/format.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { isChartVisible } from '../lib/hiddenCharts.js'

const { t } = useI18n()

const VIEWS = [
  { value: 'chart', label: t('chartUi.chart') },
  { value: 'table', label: t('chartUi.table') },
]
const PERIODS = Object.keys(PRESETS).map((key) => ({ value: key, label: t(`parametricPage.periods.${key}`, { year: PRESETS[key][0] }) }))

function load() {
  const prefs = { source: 'today', period: 'all' }
  try {
    const saved = JSON.parse(readPreference('parametric') ?? 'null')
    if (saved && typeof saved === 'object') {
      if (PORTFOLIO_SOURCES.includes(saved.source)) prefs.source = saved.source
      if (PRESETS[saved.period]) prefs.period = saved.period
    }
  } catch {
    // stockage indisponible ou illisible : valeurs par défaut
  }
  return prefs
}

const prefs = reactive(load())
const view = ref('chart')
watch(prefs, (value) => writePreference('parametric', JSON.stringify(value)), { deep: true })

const { state, hint, name: sourceName, amount } = useTestedPortfolio(() => prefs.source)

/* ---------- Calculs ---------- */

const range = computed(() => PRESETS[prefs.period])
const stats = computed(() => seriesStats(range.value[0], range.value[1]))
const weights = computed(() => (state.value.status === 'ready' ? toVector(state.value.testable.weights) : null))
const mine = computed(() => (weights.value ? portfolioStats(weights.value, stats.value) : { mean: 0, vol: 0 }))
const curve = computed(() => frontier(stats.value))
const risk = computed(() => (weights.value ? sameRisk(stats.value, mine.value.vol) : null))
const ret = computed(() => (weights.value ? sameReturn(stats.value, mine.value.mean) : null))
const gmv = computed(() => {
  const w = minVariance(stats.value)
  return { ...portfolioStats(w, stats.value), w }
})

// Pertes écrites comme toute variation du site : vrai signe moins, une décimale (formatChange, formatAmountChange)
const loss = (x) => (x > 0 ? formatChange(-x) : formatChange(0))
const money = (x) => (amount.value === null ? '–' : x > 0 ? formatAmountChange(-x * amount.value) : formatAmount(0))

const varRows = computed(() =>
  [
    { horizon: t('parametricPage.var.month'), years: 1 / 12 },
    { horizon: t('parametricPage.var.year'), years: 1 },
  ].flatMap((h) =>
    LEVELS.map((level) => ({
      key: `${h.years}-${level.key}`,
      horizon: h.horizon,
      level: percent(level.confidence),
      ...valueAtRisk(mine.value.mean, mine.value.vol, h.years, level),
    })),
  ),
)

const yearVar = (key) => valueAtRisk(mine.value.mean, mine.value.vol, 1, LEVELS.find((level) => level.key === key))

const kpis = computed(() => {
  const v95 = yearVar('95')
  const v99 = yearVar('99')
  return [
    { label: t('parametricPage.kpi.mean'), value: percent(mine.value.mean), hint: t('parametricPage.kpi.meanHint') },
    { label: t('parametricPage.kpi.vol'), value: percent(mine.value.vol), hint: t('parametricPage.kpi.volHint') },
    { label: t('parametricPage.kpi.var'), value: loss(v95.var), danger: v95.var > 0, hint: amount.value === null ? t('parametricPage.kpi.varHint') : t('parametricPage.kpi.varAmount', { amount: money(v95.var) }) },
    { label: t('parametricPage.kpi.cvar'), value: loss(v99.cvar), danger: v99.cvar > 0, hint: amount.value === null ? t('parametricPage.kpi.cvarHint') : t('parametricPage.kpi.varAmount', { amount: money(v99.cvar) }) },
  ]
})

const allocations = computed(() => [
  { key: 'mine', name: sourceName.value, ...mine.value, w: weights.value },
  { key: 'risk', name: t('parametricPage.frontier.sameRisk'), ...(risk.value ?? {}), w: risk.value?.w ?? null },
  { key: 'return', name: t('parametricPage.frontier.sameReturn'), ...(ret.value ?? {}), w: ret.value?.w ?? null },
  { key: 'gmv', name: t('parametricPage.frontier.gmv'), ...gmv.value },
])

const option = computed(() =>
  frontierOption(
    curve.value,
    PARAM_SERIES.map((series, i) => ({ name: t(`parametricPage.short.${series}`), mean: stats.value.mean[i], vol: stats.value.vol[i] })),
    { name: sourceName.value, ...mine.value },
    [risk.value && { name: t('parametricPage.frontier.sameRisk'), ...risk.value }, ret.value && { name: t('parametricPage.frontier.sameReturn'), ...ret.value }].filter(Boolean),
    {
      frontier: t('parametricPage.frontier.curve'),
      series: t('parametricPage.frontier.seriesPoints'),
      alternatives: t('parametricPage.frontier.alternatives'),
      mean: t('parametricPage.stats.mean'),
      vol: t('parametricPage.stats.vol'),
    },
  ),
)

const curveTable = computed(() => ({
  columns: [t('parametricPage.stats.vol'), t('parametricPage.stats.mean')],
  rows: curve.value.map((point) => [percent(point.vol), percent(point.mean)]),
}))

const summary = computed(() =>
  t('parametricPage.frontier.summary', {
    name: sourceName.value,
    mean: percent(mine.value.mean),
    vol: percent(mine.value.vol),
    better: risk.value ? percent(risk.value.mean) : '–',
  }),
)
</script>
