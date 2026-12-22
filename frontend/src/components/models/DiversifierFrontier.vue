<!--
  Frontière avec un actif diversifiant (Simulation > Parametric, sous la frontière efficiente :
  views/SimulationParametricPage.vue) : les actifs de ton
  portefeuille, chacun séparément (ta répartition d'aujourd'hui par défaut, en actifs bruts comme le reste de
  Simulation, ou ta cible, ou un portefeuille modèle : composables/useTestedPortfolio.js), et un actif ajouté, choisi par
  onglet. Les paramètres de l'actif (rendement, volatilité, corrélation avec chacun des actifs) sont préremplis (historique de la période choisie, ou hypothèses de départ) et se règlent au curseur ;
  le levier emprunte au taux sans risque + spread. En tête de la carte, le résultat (meilleur ratio de Sharpe du
  portefeuille tel quel et avec l'actif) ; le titre et l'explication du graphique sont juste au-dessus du graphique.
  Calculs : lib/diversifier.js ; graphique : lib/charts/diversifier.js. Portefeuille, période, onglet, levier et spread
  sont gardés par le navigateur (lib/preferences.js, « diversifier ») ; les curseurs de l'actif repartent des valeurs
  préremplies à chaque visite.
-->
<template>
  <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-diversifiant">
    <header class="border-b border-line px-4 pt-4 sm:px-6">
      <!-- Ce qu'apporte l'actif : meilleur Sharpe du portefeuille tel quel, puis avec lui -->
      <div class="flex items-start justify-between gap-x-3 sm:gap-x-6">
        <p class="min-w-0 max-w-4xl text-h3 text-ink" aria-live="polite">{{ ready ? gainText : t('diversifierPage.title') }}</p>
        <!-- Toujours en haut à droite du cadre, comme dans ChartHeader.vue -->
        <SegmentedControl v-if="ready" v-model="view" compact class="shrink-0" :options="VIEWS" :label="t('chartUi.display')" data-testid="chart-view" />
      </div>
      <div class="mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <PortfolioPicker id="div-source" v-model="prefs.source" :hint="hint" class="min-w-0 flex-1" />
        <div>
          <p class="text-sm font-medium text-ink">{{ t('diversifierPage.period') }}</p>
          <SegmentedControl v-model="prefs.period" class="mt-1" :options="PERIODS" :label="t('diversifierPage.period')" />
        </div>
      </div>
      <p v-if="composition" class="mt-3 text-sm text-ink-2">{{ composition }}</p>
      <p v-if="bitcoinNote" class="mt-1 text-sm text-ink-2">{{ bitcoinNote }}</p>
      <!-- Onglets : l'actif ajouté (flèches gauche / droite, Début, Fin) -->
      <div role="tablist" :aria-label="t('diversifierPage.tabs')" class="mt-4 flex flex-wrap gap-1" @keydown="onTabKey">
        <button
          v-for="item in DIVERSIFIERS"
          :id="`div-tab-${item.key}`"
          :key="item.key"
          :ref="(el) => (tabRefs[item.key] = el)"
          type="button"
          role="tab"
          :aria-selected="item.key === prefs.asset"
          :tabindex="item.key === prefs.asset ? 0 : -1"
          aria-controls="div-panel"
          class="-mb-px rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors duration-150"
          :class="item.key === prefs.asset ? 'border-accent text-ink' : 'border-transparent text-ink-2 hover:text-ink'"
          @click="select(item.key)"
        >
          {{ t(`diversifierPage.assets.${item.key}`) }}
        </button>
      </div>
    </header>

    <div id="div-panel" role="tabpanel" :aria-labelledby="`div-tab-${prefs.asset}`" class="p-4 sm:p-6">
      <PortfolioUnavailable v-if="!ready" :state="state" @fallback="prefs.source = FALLBACK_SOURCE" />

      <template v-else>
        <p class="text-sm text-ink-3">{{ origin }}</p>

        <div class="mt-4 grid gap-x-8 gap-y-5 md:grid-cols-2 lg:grid-cols-3">
          <label v-for="slider in assetSliders" :key="slider.key" class="block">
            <span class="flex items-baseline justify-between gap-3">
              <span class="text-sm font-medium text-ink">{{ slider.label }}</span>
              <span class="font-semibold tabular-nums text-ink">{{ slider.text }}</span>
            </span>
            <input
              type="range"
              :min="slider.min"
              :max="slider.max"
              :step="slider.step"
              :value="slider.value"
              class="mt-2 w-full accent-accent"
              @input="slider.set(Number($event.target.value))"
            />
          </label>
        </div>
        <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" class="text-sm font-semibold text-accent underline-offset-4 hover:underline" @click="reset">
            {{ t('diversifierPage.reset') }}
          </button>
          <p v-if="!model.consistent" class="text-sm font-medium text-danger" role="status">{{ t('diversifierPage.inconsistent') }}</p>
        </div>

        <div class="mt-6 grid gap-x-8 gap-y-5 border-t border-line pt-5 md:grid-cols-2">
          <div>
            <label class="flex items-center gap-2 text-sm font-medium text-ink">
              <input v-model="prefs.leverage" type="checkbox" class="h-4 w-4 accent-accent" />
              {{ t('diversifierPage.leverage') }}
            </label>
            <p class="mt-2 text-sm text-ink-2">{{ leverageText }}</p>
          </div>
          <div class="space-y-5">
            <label v-for="slider in rateSliders" :key="slider.key" class="block">
              <span class="flex items-baseline justify-between gap-3">
                <span class="text-sm font-medium text-ink">{{ slider.label }}</span>
                <span class="font-semibold tabular-nums text-ink">{{ slider.text }}</span>
              </span>
              <input
                type="range"
                :min="slider.min"
                :max="slider.max"
                :step="slider.step"
                :value="slider.value"
                :disabled="slider.disabled"
                class="mt-2 w-full accent-accent disabled:opacity-50"
                @input="slider.set(Number($event.target.value))"
              />
            </label>
            <p class="text-sm text-ink-2">
              {{ t('diversifierPage.borrowRate', { rate: percent(riskFree + prefs.spread), riskFree: percent(riskFree), spread: percent(prefs.spread) }) }}
            </p>
          </div>
        </div>

        <div class="mt-6 border-t border-line pt-5">
          <h2 id="titre-diversifiant" class="text-h3 text-ink">{{ t('diversifierPage.title') }}</h2>
          <p class="mt-1 max-w-3xl text-ink-2">{{ t('diversifierPage.lead') }}</p>
        </div>
        <DataTableView
          v-if="view === 'table'"
          class="mt-4"
          :columns="table.columns"
          :rows="table.rows"
          :numeric="table.columns.map((_, i) => i > 0)"
          :caption="t('diversifierPage.tableCaption')"
        />
        <BaseChart v-else class="mt-2" :option="option" :height="500" :min-width="560" :label="summary" />

        <dl v-if="model.tangent" class="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          <div v-for="kpi in tangentKpis" :key="kpi.label" class="rounded-lg border border-line bg-wash p-4">
            <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
            <dd class="mt-1 text-xl font-bold tabular-nums text-ink">{{ kpi.value }}</dd>
          </div>
        </dl>
        <p v-else class="mt-6 text-ink-2">{{ t('diversifierPage.noTangent') }}</p>
        <p class="mt-4 text-sm text-ink-3">{{ t('diversifierPage.note') }}</p>
      </template>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../charts/BaseChart.vue'
import DataTableView from '../charts/DataTableView.vue'
import PortfolioPicker from '../simulation/PortfolioPicker.vue'
import PortfolioUnavailable from '../simulation/PortfolioUnavailable.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import { FALLBACK_SOURCE, PORTFOLIO_SOURCES, useTestedPortfolio } from '../../composables/useTestedPortfolio.js'
import { useTheme } from '../../composables/useTheme.js'
import { DIVERSIFIERS, DIVERSIFIER_PERIODS, defaultRiskFree, diversifierDefaults, diversifierModel, periodStats, portfolioWeights } from '../../lib/diversifier.js'
import { diversifierOption } from '../../lib/charts/diversifier.js'
import { formatDecimal2, percent } from '../../lib/format.js'
import { chartInk } from '../../lib/palette.js'
import { currentAmounts } from '../../lib/target.js'
import { readPreference, writePreference } from '../../lib/preferences.js'

const { t } = useI18n()
const theme = useTheme()

const PERIODS = Object.keys(DIVERSIFIER_PERIODS).map((key) => ({ value: key, label: t(`parametricPage.periods.${key}`, { year: DIVERSIFIER_PERIODS[key][0] }) }))
const VIEWS = [
  { value: 'chart', label: t('chartUi.chart') },
  { value: 'table', label: t('chartUi.table') },
]

/** Choix gardés : portefeuille, période, onglet, levier, spread ; valeurs par défaut si rien d'enregistré ou illisible. */
function load() {
  const prefs = { source: 'today', period: 'all', asset: 'gold', leverage: true, spread: 0.003 }
  try {
    const saved = JSON.parse(readPreference('diversifier') ?? 'null')
    if (saved && typeof saved === 'object') {
      if (PORTFOLIO_SOURCES.includes(saved.source)) prefs.source = saved.source
      if (DIVERSIFIER_PERIODS[saved.period]) prefs.period = saved.period
      if (DIVERSIFIERS.some((d) => d.key === saved.asset)) prefs.asset = saved.asset
      if (typeof saved.leverage === 'boolean') prefs.leverage = saved.leverage
      if (Number.isFinite(saved.spread) && saved.spread >= 0 && saved.spread <= 0.03) prefs.spread = saved.spread
    }
  } catch {
    // stockage indisponible ou illisible : valeurs par défaut
  }
  return prefs
}
const prefs = reactive(load())
watch(prefs, (value) => writePreference('diversifier', JSON.stringify(value)), { deep: true })

const view = ref('chart')
const range = computed(() => DIVERSIFIER_PERIODS[prefs.period])
// Séries de Damodaran, plus le bitcoin sur les 10 dernières années
const stats = computed(() => periodStats(range.value[0], range.value[1]))

// Portefeuille : ses classes d'actifs en séries historiques (la part sans historique est mise de côté)
// Ta répartition d'aujourd'hui suit le bouton Brut / Net du menu de Models (dettes déduites en net)
// Actifs bruts, comme les autres méthodes de Simulation (pas de bouton Brut / Net dans cette rubrique)
const { state, hint, name: portfolioName, portfolio } = useTestedPortfolio(() => prefs.source, () => 'gross')
const ready = computed(() => state.value.status === 'ready')
// Part de tes cryptos dans ta répartition d'aujourd'hui (type d'actif « crypto ») : comptée comme du bitcoin quand la
// période a son historique, sinon mise de côté avec le reste de ce qui n'a pas de série
const cryptoShare = computed(() => {
  if (prefs.source !== 'today') return 0
  const types = currentAmounts(portfolio.data.value, 'types', 'gross')
  return types ? (types.amounts.crypto ?? 0) / types.total : 0
})
const held = computed(() => (ready.value ? portfolioWeights(stats.value, state.value.testable, cryptoShare.value) : null))
const weights = computed(() => held.value?.weights ?? null)

const composition = computed(() => {
  if (!ready.value) return ''
  const w = weights.value
  const parts = stats.value.series.map((series, i) => ({ series, share: w[i] }))
    .filter((part) => part.share > 0.0005)
    .sort((a, b) => b.share - a.share)
    .map((part) => `${t(`parametricPage.short.${part.series}`)} ${percent(part.share)}`)
    .join(', ')
  const excluded = held.value.excluded
  const text = t('diversifierPage.composition', { portfolio: portfolioName.value, parts })
  return excluded > 0.0005 ? `${text} ${t('testedPortfolio.excluded', { share: percent(excluded) })}` : text
})

const bitcoinNote = computed(() =>
  stats.value.series.includes('bitcoin') ? t('diversifierPage.bitcoinIncluded', { from: range.value[0], to: range.value[1] }) : '',
)

const params = reactive({ mean: 0, vol: 0, corr: {}, historical: true })
const riskFree = ref(0)

function reset() {
  if (weights.value) Object.assign(params, diversifierDefaults(prefs.asset, stats.value, weights.value))
}
function select(key) {
  prefs.asset = key
  reset()
}
// Nouvelle période ou nouveau portefeuille : paramètres préremplis recalculés
watch([stats, weights], reset, { immediate: true })
watch(stats, (value) => (riskFree.value = defaultRiskFree(value)), { immediate: true })

// Onglets au clavier : flèches, Début et Fin déplacent la sélection et le focus
const tabRefs = {}
function onTabKey(event) {
  const keys = DIVERSIFIERS.map((d) => d.key)
  const i = keys.indexOf(prefs.asset)
  const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: keys.length - 1 }[event.key]
  if (next === undefined) return
  event.preventDefault()
  const key = keys[(next + keys.length) % keys.length]
  select(key)
  nextTick(() => tabRefs[key]?.focus())
}

const round = (x, step) => Math.round(x / step) * step
// Rendement, volatilité, puis une corrélation par actif du portefeuille
const assetSliders = computed(() => [
  { key: 'mean', label: t('diversifierPage.mean'), min: -0.02, max: 0.3, step: 0.001, value: params.mean, text: percent(params.mean), set: (v) => (params.mean = round(v, 0.001)) },
  { key: 'vol', label: t('diversifierPage.vol'), min: 0.01, max: 0.9, step: 0.005, value: params.vol, text: percent(params.vol), set: (v) => (params.vol = round(v, 0.005)) },
  ...Object.keys(params.corr).map((series) => ({
    key: `corr-${series}`,
    label: t('diversifierPage.corrWith', { asset: t(`parametricPage.short.${series}`) }),
    min: -1,
    max: 1,
    step: 0.05,
    value: params.corr[series],
    text: formatDecimal2(params.corr[series]),
    set: (v) => (params.corr[series] = round(v, 0.05)),
  })),
])
const rateSliders = computed(() => [
  { key: 'riskFree', label: t('diversifierPage.riskFree'), min: 0, max: 0.08, step: 0.001, value: riskFree.value, text: percent(riskFree.value), set: (v) => (riskFree.value = round(v, 0.001)) },
  { key: 'spread', label: t('diversifierPage.spread'), min: 0, max: 0.03, step: 0.001, value: prefs.spread, text: percent(prefs.spread), disabled: !prefs.leverage, set: (v) => (prefs.spread = round(v, 0.001)) },
])

const origin = computed(() =>
  params.historical
    ? t(prefs.asset === 'bitcoin' ? 'diversifierPage.fromHistoryBitcoin' : 'diversifierPage.fromHistory', { from: range.value[0], to: range.value[1] })
    : [t(`diversifierPage.assumed.${prefs.asset}`), prefs.asset === 'bitcoin' ? t('diversifierPage.bitcoinAssumedHint') : '', t('diversifierPage.assumedCorr')]
        .filter(Boolean)
        .join(' '),
)

const model = computed(() =>
  ready.value
    ? diversifierModel({ stats: stats.value, weights: weights.value, key: prefs.asset, params, riskFree: riskFree.value, spread: prefs.spread, leverage: prefs.leverage })
    : null,
)

const assetName = computed(() => t(`diversifierPage.assets.${prefs.asset}`))
// Un nom par actif du calcul : ceux du portefeuille, puis l'actif ajouté
const names = computed(() => [...model.value.assets.series.map((series) => t(`parametricPage.short.${series}`)), assetName.value])
const addedShare = (p) => p.w[p.w.length - 1]

const gainText = computed(() => {
  const m = model.value
  if (!m.tangent) return t('diversifierPage.noTangent')
  const values = {
    asset: assetName.value,
    portfolio: portfolioName.value,
    base: formatDecimal2(m.base.sharpe),
    without: m.without.tangent ? formatDecimal2(m.without.tangent.sharpe) : formatDecimal2(m.base.sharpe),
    with: formatDecimal2(m.tangent.sharpe),
    share: percent(addedShare(m.tangent)),
  }
  // Trois chiffres : ton portefeuille tel quel, tes actifs réorganisés, puis avec l'actif ajouté (ou sans lui s'il n'entre pas)
  // Le gain compte, pas la part : quelques dixièmes de pour cent d'un actif très rentable (bitcoin) suffisent parfois
  const included = !m.without.tangent || m.tangent.sharpe - m.without.tangent.sharpe >= 0.005
  return t(included ? 'diversifierPage.gain' : 'diversifierPage.notIncluded', values)
})

const leverageText = computed(() => {
  const m = model.value
  if (!prefs.leverage) return t('diversifierPage.leverageOff')
  if (!m.tangent) return t('diversifierPage.noTangent')
  const parts = []
  if (m.sameVol) parts.push(t('diversifierPage.sameVolText', { leverage: formatDecimal2(m.sameVol.L), mean: percent(m.sameVol.mean), base: percent(m.base.mean), portfolio: portfolioName.value }))
  if (m.below.length) parts.push(t('diversifierPage.belowNote'))
  return parts.join(' ')
})

const tangentKpis = computed(() => {
  const tg = model.value.tangent
  return [
    { label: t('diversifierPage.sharpe'), value: formatDecimal2(tg.sharpe) },
    { label: t('parametricPage.stats.mean'), value: percent(tg.mean) },
    { label: t('parametricPage.stats.vol'), value: percent(tg.vol) },
    ...names.value.map((name, i) => ({ label: name, value: percent(tg.w[i]) })),
  ]
})

// Vue tableau : ton portefeuille, puis la frontière efficiente du moins risqué au plus risqué, avec la répartition
const table = computed(() => {
  const row = (p) => [percent(p.vol), percent(p.mean), formatDecimal2((p.mean - riskFree.value) / p.vol), ...p.w.map((x) => percent(x))]
  const frontierRows = model.value.curve.filter((_, k, all) => k % 5 === 0 || k === all.length - 1)
  return {
    columns: [t('diversifierPage.mixColumn'), t('parametricPage.stats.vol'), t('parametricPage.stats.mean'), t('diversifierPage.sharpe'), ...names.value],
    rows: [[portfolioName.value, ...row(model.value.base)], ...frontierRows.map((p) => [t('parametricPage.frontier.curve'), ...row(p)])],
  }
})

const option = computed(() =>
  diversifierOption(
    model.value,
    {
      mean: t('parametricPage.stats.mean'),
      vol: t('parametricPage.stats.vol'),
      sharpe: t('diversifierPage.sharpe'),
      sharpeHigh: t('diversifierPage.sharpeHigh'),
      sharpeLow: t('diversifierPage.sharpeLow'),
      cloud: t('diversifierPage.cloud'),
      frontier: t('parametricPage.frontier.curve'),
      tangent: t('diversifierPage.tangent'),
      without: t('diversifierPage.without', { asset: assetName.value }),
      withoutTangent: t('diversifierPage.withoutTangent', { asset: assetName.value }),
      portfolio: portfolioName.value,
      line: t('diversifierPage.line'),
      below: t('diversifierPage.below'),
      sameVol: t('diversifierPage.sameVol'),
      sameReturn: t('diversifierPage.sameReturn'),
      alone: t('diversifierPage.alone'),
      leverage: t('diversifierPage.leverageShort'),
      names: names.value,
    },
    chartInk(theme.isDark.value ? 'dark' : 'light'),
  ),
)

const summary = computed(() =>
  model.value?.tangent
    ? t('diversifierPage.summary', { asset: assetName.value, portfolio: portfolioName.value, sharpe: formatDecimal2(model.value.tangent.sharpe), share: percent(addedShare(model.value.tangent)) })
    : t('diversifierPage.noTangent'),
)
</script>
