<!--
  Page « Stress testing » de la rubrique Simulation (/simulation/stress-testing, menu à gauche : SimulationLayout.vue) :
  les grandes crises (1929, 1973-1974, 2000-2002, 2008, 2020, 2022) rejouées sur une répartition, la perte en % et en
  montant, catégorie par catégorie, et un choc sur mesure (la variation de chaque classe d'actifs, réglée à la main).
  Portefeuille testé, au choix : ta répartition d'aujourd'hui, ta cible de Models > Target ou un portefeuille modèle
  (composables/useTestedPortfolio.js). Montants : ton patrimoine brut d'aujourd'hui (formatAmount : masqués par
  Privacy). Calculs : lib/stress.js ; graphique : lib/charts/stress.js. Choix gardés par le navigateur
  (lib/preferences.js, « stress »).
-->
<template>
  <div>
    <header class="max-w-3xl">
      <p class="text-sm font-semibold text-ink-3">{{ MENU_NAMES.stress }}</p>
      <h1 class="mt-1 text-h2 text-ink">{{ t('simMethods.stress.title') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('stressPage.lead') }}</p>
    </header>

    <!-- Choix du portefeuille -->
    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-portefeuille">
      <h2 id="titre-portefeuille" class="sr-only">{{ t('testedPortfolio.source.label') }}</h2>
      <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <PortfolioPicker id="st-source" v-model="prefs.source" :hint="hint" class="min-w-0 flex-1" />
        <p v-if="state.status === 'ready'" class="max-w-xs text-sm text-ink-2">
          <template v-if="amount !== null">{{ t('stressPage.amount', { amount: formatAmount(amount) }) }}</template>
          <template v-else>{{ t('stressPage.noAmount') }}</template>
        </p>
      </div>
    </section>

    <PortfolioUnavailable v-if="state.status !== 'ready'" class="mt-8" :state="state" @fallback="prefs.source = FALLBACK_SOURCE" />

    <template v-else>
      <!-- Repères -->
      <section aria-labelledby="titre-reperes" class="mt-8">
        <h2 id="titre-reperes" class="sr-only">{{ t('stressPage.results') }}</h2>
        <dl class="grid gap-4 sm:grid-cols-3">
          <div v-for="kpi in kpis" :key="kpi.label" class="rounded-xl border border-line bg-paper p-5 shadow-soft">
            <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
            <dd class="mt-1 text-2xl font-bold tabular-nums" :class="kpi.negative ? 'text-danger' : 'text-ink'">{{ kpi.value }}</dd>
            <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
          </div>
        </dl>
      </section>

      <!-- Toutes les crises -->
      <!-- Carte masquable pour tous par le propriétaire (page Simulation visibility, lib/hiddenCharts.js) -->
      <section v-if="isChartVisible('simulation-stress-crises')" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-crises">
        <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0">
            <h2 id="titre-crises" class="text-h3 text-ink">{{ t('stressPage.chart.title') }}</h2>
            <p class="mt-1 text-ink-2">{{ t('stressPage.chart.note') }}</p>
          </div>
          <SegmentedControl v-model="view" :options="VIEWS" :label="t('chartUi.display')" />
        </header>
        <div class="p-4 sm:p-6">
          <DataTableView v-if="view === 'table'" :columns="table.columns" :rows="table.rows" :numeric="table.numeric" :caption="t('stressPage.chart.title')" />
          <BaseChart v-else :option="option" :height="400" :min-width="340" :label="summary" />
        </div>
      </section>

      <!-- Une crise, catégorie par catégorie -->
      <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-detail">
        <header class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0 max-w-2xl">
            <h2 id="titre-detail" class="text-h3 text-ink">{{ t('stressPage.detail.title') }}</h2>
            <p class="mt-1 text-ink-2">{{ detail.what }}</p>
          </div>
          <div>
            <label for="st-detail" class="sr-only">{{ t('stressPage.detail.choose') }}</label>
            <AppSelect id="st-detail" v-model="prefs.detail">
              <option v-for="row in rows" :key="row.key" :value="row.key">{{ row.name }}</option>
            </AppSelect>
          </div>
        </header>
        <div class="overflow-x-auto p-4 sm:p-6">
          <p v-if="detail.period" class="mb-3 text-sm text-ink-3">{{ detail.period }}</p>
          <table class="w-full min-w-[640px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('stressPage.detail.class') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('stressPage.detail.share') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('stressPage.detail.shock') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('stressPage.detail.effect') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('stressPage.detail.amount') }}</th>
                <th scope="col" class="py-2 font-medium">{{ t('stressPage.detail.series') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in detail.rows" :key="row.cls" class="border-b border-line">
                <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ t(`modelsPage.classes.${row.cls}`) }}</th>
                <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ percent(row.share) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums" :class="row.shock < 0 ? 'text-danger' : 'text-ink'">{{ signed(row.shock) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ signed(row.effect) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ money(row.amount) }}</td>
                <td class="py-2 text-ink-2">
                  {{ detail.key === 'custom' ? t('stressPage.custom.series') : t(`testedPortfolio.series.${row.series}`) }}
                  <span v-if="row.proxy && detail.key !== 'custom'" class="ml-2 rounded-md border border-line bg-wash px-1.5 py-0.5 text-xs text-ink-3">{{ t('testedPortfolio.proxy') }}</span>
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" class="pt-3 pr-4 font-semibold text-ink">{{ t('stressPage.detail.total') }}</th>
                <td class="pt-3 pr-4 text-right tabular-nums text-ink-2">{{ percent(1) }}</td>
                <td class="pt-3 pr-4"></td>
                <td class="pt-3 pr-4 text-right font-semibold tabular-nums" :class="detail.total < 0 ? 'text-danger' : 'text-ink'">{{ signed(detail.total) }}</td>
                <td class="pt-3 pr-4 text-right font-semibold tabular-nums text-ink">{{ money(detail.amount) }}</td>
                <td class="pt-3"></td>
              </tr>
            </tfoot>
          </table>
          <p v-if="tested.excluded > 0.0005" class="mt-4 text-sm text-ink-2">
            {{ t('testedPortfolio.excluded', { share: percent(tested.excluded) }) }}
          </p>
          <p v-if="detail.key !== 'custom' && detail.rows.some((row) => row.proxy)" class="mt-2 text-sm text-ink-3">{{ t('stressPage.detail.proxyHelp') }}</p>
        </div>
      </section>

      <!-- Choc sur mesure -->
      <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-sur-mesure">
        <header class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
          <div class="min-w-0 max-w-2xl">
            <h2 id="titre-sur-mesure" class="text-h3 text-ink">{{ t('stressPage.custom.title') }}</h2>
            <p class="mt-1 text-ink-2">{{ t('stressPage.custom.note', { min: formatNumber(CUSTOM_MIN), max: formatNumber(CUSTOM_MAX) }) }}</p>
          </div>
          <div class="flex flex-wrap items-end gap-2">
            <div>
              <label for="st-from" class="block text-sm font-medium text-ink">{{ t('stressPage.custom.startFrom') }}</label>
              <AppSelect id="st-from" v-model="startFrom" class="mt-1">
                <option v-for="episode in EPISODES" :key="episode.key" :value="episode.key">{{ t(`stressPage.episodes.${episode.key}.name`) }}</option>
              </AppSelect>
            </div>
            <AppButton variant="secondary" size="sm" @click="applyStart">{{ t('stressPage.custom.apply') }}</AppButton>
          </div>
        </header>
        <div class="overflow-x-auto p-4 sm:p-6">
          <table class="w-full min-w-[480px] text-left text-sm">
            <thead class="border-b border-line text-ink-2">
              <tr>
                <th scope="col" class="py-2 pr-4 font-medium">{{ t('stressPage.detail.class') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('stressPage.detail.share') }}</th>
                <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('stressPage.custom.change') }}</th>
                <th scope="col" class="py-2 text-right font-medium">{{ t('stressPage.detail.effect') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in customResult.rows" :key="row.cls" class="border-b border-line last:border-0">
                <th scope="row" class="py-2 pr-4 font-medium text-ink">
                  <label :for="`st-choc-${row.cls}`">{{ t(`modelsPage.classes.${row.cls}`) }}</label>
                </th>
                <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ percent(row.share) }}</td>
                <td class="py-2 pr-4 text-right">
                  <span class="inline-flex items-center gap-1">
                    <input
                      :id="`st-choc-${row.cls}`"
                      v-model.number="prefs.custom[row.cls]"
                      type="number"
                      :min="CUSTOM_MIN"
                      :max="CUSTOM_MAX"
                      step="1"
                      inputmode="numeric"
                      class="w-20 rounded-md border border-line-strong bg-paper px-2 py-1 text-right tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    />
                    <span class="text-ink-2" aria-hidden="true">%</span>
                  </span>
                </td>
                <td class="py-2 text-right tabular-nums text-ink">{{ signed(row.effect) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-4 font-semibold text-ink" aria-live="polite">
            {{
              customResult.amount === null
                ? t('stressPage.custom.result', { total: signed(customResult.total) })
                : t('stressPage.custom.resultAmount', { total: signed(customResult.total), amount: money(customResult.amount) })
            }}
          </p>
        </div>
      </section>

      <!-- Source et limites -->
      <section class="mt-8 max-w-3xl text-ink-2" aria-labelledby="titre-limites">
        <h2 id="titre-limites" class="text-h3 text-ink">{{ t('stressPage.limitsTitle') }}</h2>
        <p class="mt-3">
          {{ t('stressPage.sourceText', { stocks: EPISODES_SOURCE.name, others: SOURCE.name }) }}
          <a :href="EPISODES_SOURCE.url" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ t('stressPage.sourceStocks') }}</a>
          ·
          <a :href="SOURCE.url" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ t('stressPage.sourceOthers') }}</a>
        </p>
        <ul class="mt-3 list-disc space-y-1 pl-5">
          <li v-for="limit in tList('stressPage.limits')" :key="limit">{{ limit }}</li>
        </ul>
        <p class="mt-4 text-sm">{{ t('stressPage.notAdvice') }}</p>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import AppSelect from '../components/ui/AppSelect.vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
import SegmentedControl from '../components/ui/SegmentedControl.vue'
import BaseChart from '../components/charts/BaseChart.vue'
import DataTableView from '../components/charts/DataTableView.vue'
import PortfolioPicker from '../components/simulation/PortfolioPicker.vue'
import PortfolioUnavailable from '../components/simulation/PortfolioUnavailable.vue'
import { FALLBACK_SOURCE, PORTFOLIO_SOURCES, useTestedPortfolio } from '../composables/useTestedPortfolio.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { tList } from '../i18n/index.js'
import { SOURCE } from '../lib/backtestData.js'
import {
  CUSTOM_MAX,
  CUSTOM_MIN,
  EPISODES,
  EPISODES_SOURCE,
  applyShock,
  benchmarkShock,
  customFrom,
  customValue,
  runEpisodes,
} from '../lib/stress.js'
import { stressOption } from '../lib/charts/stress.js'
import { formatAmount, formatMonthYear, formatNumber, percent } from '../lib/format.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { isChartVisible } from '../lib/hiddenCharts.js'

const { t } = useI18n()

const VIEWS = [
  { value: 'chart', label: t('chartUi.chart') },
  { value: 'table', label: t('chartUi.table') },
]

/** Fraction -> « -34,1 % », « +20,2 % » : le signe est toujours écrit. */
const signed = (fraction) => (fraction > 0 ? `+${percent(fraction)}` : percent(fraction))
/** Montant, ou « – » sans feuille lisible. */
const money = (value) => (value === null || value === undefined ? '–' : formatAmount(value))

/* ---------- Choix retenus par le navigateur ---------- */

const START_EPISODE = 'gfc2008'
/** Choc sur mesure de départ (en %) : celui de la crise de 2008. */
const START = customFrom(START_EPISODE)
const DETAILS = [...EPISODES.map((episode) => episode.key), 'custom']

function load() {
  const prefs = { source: 'today', detail: START_EPISODE, custom: { ...START } }
  try {
    const saved = JSON.parse(readPreference('stress') ?? 'null')
    if (saved && typeof saved === 'object') {
      if (PORTFOLIO_SOURCES.includes(saved.source)) prefs.source = saved.source
      if (DETAILS.includes(saved.detail)) prefs.detail = saved.detail
      if (saved.custom && typeof saved.custom === 'object') {
        // Classe jamais réglée : valeur de départ ; case vidée : 0
        for (const cls of Object.keys(START)) if (cls in saved.custom) prefs.custom[cls] = customValue(saved.custom, cls, 0)
      }
    }
  } catch {
    // stockage indisponible ou illisible : valeurs par défaut
  }
  return prefs
}

const prefs = reactive(load())
const view = ref('chart')
const startFrom = ref(START_EPISODE)
watch(prefs, (value) => writePreference('stress', JSON.stringify(value)), { deep: true })

function applyStart() {
  prefs.custom = customFrom(startFrom.value)
}

/* ---------- Portefeuille testé et chocs ---------- */

const { state, hint, name: sourceName, amount } = useTestedPortfolio(() => prefs.source)
const tested = computed(() => (state.value.status === 'ready' ? state.value.testable : null))

/** Choc sur mesure d'une classe (fraction) ; une case vide compte pour 0. */
const customShock = (cls) => customValue(prefs.custom, cls, 0) / 100

const customResult = computed(() => (tested.value ? applyShock(tested.value, customShock, amount.value) : { total: 0, amount: null, rows: [] }))

const periodOf = (episode) => t('stressPage.period', { from: formatMonthYear(episode.from), to: formatMonthYear(episode.to) })

/** Une ligne par crise, puis le choc sur mesure : nom, période, effet, montant, repères, détail. */
const rows = computed(() => {
  if (!tested.value) return []
  const results = runEpisodes(tested.value, amount.value)
  return [
    ...EPISODES.map((episode, i) => ({
      key: episode.key,
      name: t(`stressPage.episodes.${episode.key}.name`),
      what: t(`stressPage.episodes.${episode.key}.what`),
      period: periodOf(episode),
      ...results[i],
      stocks: benchmarkShock('stocks', episode.key),
      sixtyForty: benchmarkShock('sixtyForty', episode.key),
    })),
    {
      key: 'custom',
      name: t('stressPage.custom.name'),
      what: t('stressPage.custom.what'),
      period: '',
      ...customResult.value,
      // Repères sous ton choc : actions = ta variation des actions US / monde, obligations = celle des obligations moyennes
      stocks: customShock('equity'),
      sixtyForty: 0.6 * customShock('equity') + 0.4 * customShock('bondsMid'),
    },
  ]
})

const detail = computed(() => rows.value.find((row) => row.key === prefs.detail) ?? rows.value[0] ?? { rows: [] })

/* ---------- Repères, graphique, tableau ---------- */

const worst = computed(() =>
  rows.value.filter((row) => row.key !== 'custom').reduce((low, row) => (!low || row.total < low.total ? row : low), null),
)

const kpis = computed(() => {
  const w = worst.value
  if (!w) return []
  const c = customResult.value
  return [
    {
      label: t('stressPage.kpi.worst'),
      value: signed(w.total),
      negative: w.total < 0,
      hint: t('stressPage.kpi.worstHint', { name: w.name, stocks: signed(w.stocks) }),
    },
    {
      label: t('stressPage.kpi.worstAmount'),
      value: money(w.amount),
      negative: w.amount !== null && w.amount < 0,
      hint: w.amount === null ? t('stressPage.noAmount') : t('stressPage.kpi.worstAmountHint', { name: w.name }),
    },
    {
      label: t('stressPage.kpi.custom'),
      value: signed(c.total),
      negative: c.total < 0,
      hint: c.amount === null ? t('stressPage.kpi.customHint') : t('stressPage.kpi.customAmountHint', { amount: money(c.amount) }),
    },
  ]
})

const names = computed(() => ({
  portfolio: sourceName.value,
  stocks: t('stressPage.runs.stocks'),
  sixtyForty: t('stressPage.runs.sixtyForty'),
}))

const option = computed(() => stressOption(rows.value, names.value))

const table = computed(() => ({
  columns: [
    t('stressPage.table.crisis'),
    t('stressPage.table.period'),
    names.value.portfolio,
    t('stressPage.detail.amount'),
    names.value.stocks,
    names.value.sixtyForty,
  ],
  numeric: [false, false, true, true, true, true],
  rows: rows.value.map((row) => [row.name, row.period || '–', signed(row.total), money(row.amount), signed(row.stocks), signed(row.sixtyForty)]),
}))

const summary = computed(() => {
  const w = worst.value
  if (!w) return ''
  return t('stressPage.chart.summary', { name: names.value.portfolio, worst: w.name, loss: signed(w.total), stocks: signed(w.stocks) })
})
</script>
