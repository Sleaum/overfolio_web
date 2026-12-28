<!--
  Page « Performance » (/charts/performance) : ce que tes placements ont vraiment rapporté, versements mis à part.
  Tables : history (patrimoine net à chaque relevé, positions actuelles comprises) et inout (versements, facultative).
  Réglages sous le titre, comme sur Flow : année (?annee=2026) et mois de début et de fin (?de=2026-03&a=2026-09), puis
  le patrimoine suivi : tout, le financier seul ou l'usage seul (biens d'usage choisis dans Snapshot, lib/usageWealth.js ;
  choix gardé par le navigateur, proposé seulement si les relevés ont les deux). Toute la page suit ces réglages.
  Tes versements (inout) sont mis à part pour tout le patrimoine. Pour le financier ou l'usage seul : les lignes de inout
  de ce patrimoine, si sa colonne Wealth le dit (scopeFlows de lib/returns.js). Sans elle, pour le financier : les achats et les ventes sont lus dans history, ligne par ligne (positionFlows de lib/returns.js ; sans
  colonne Quantity, tes versements comme pour tout le patrimoine). Pour l'usage seul, rien n'est mis à part. La page dit
  ce que mesure chaque choix.
  Haut : Investi, Gain, Rendement annuel (IRR), Performance (TWR), puis du patrimoine de départ à celui d'arrivée
  (départ, versements, retraits, gain, arrivée).
  Milieu : risque et régularité (perte maximale, volatilité, ratio de Sharpe avec le taux sans risque choisi,
  meilleur et pire mois, mois en hausse). Bas : cinq graphiques (components/charts/ChartPanel.vue).
  Calculs : lib/returns.js ; graphiques : lib/charts/returns.js. Toujours en net, quel que soit le bouton Brut / Net.
-->
<template>
  <div>
    <PageTabs page="performance" />
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.performance') }}{{ year ? ` ${year}` : '' }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('performancePage.lead', { currency: currencyLabel() }) }}</p>
    </header>

    <!-- Période : année, puis mois de début et de fin -->
    <section
      v-if="status === 'ready' && (years.length > 1 || months.length > 1 || usageSplit)"
      class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6"
      :aria-label="t('performancePage.settings')"
      data-testid="performance-settings"
    >
      <PeriodPicker
        v-if="years.length > 1 || months.length > 1"
        id="annee-performance"
        :years="years"
        :year="year"
        :months="months"
        :range="range"
        @year="setYear"
        @months="setMonths"
      />

      <!-- Patrimoine financier et patrimoine d'usage : tout, le financier seul ou l'usage seul -->
      <div
        v-if="usageSplit"
        :class="years.length > 1 || months.length > 1 ? 'mt-6 border-t border-line pt-5' : ''"
        data-testid="performance-scope"
      >
        <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 id="titre-perimetre" class="text-sm font-semibold text-ink">{{ t('usageWealth.title') }}</h2>
          <SegmentedControl :model-value="scope" :options="SCOPE_OPTIONS" :label="t('usageWealth.title')" @update:model-value="setScope" />
        </div>
        <i18n-t keypath="performancePage.scope.hint" tag="p" scope="global" class="mt-2 max-w-3xl text-sm text-ink-3">
          <template #choice>
            <router-link :to="{ hash: '#patrimoine-usage' }" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ t('usageWealth.chooseTitle') }}</router-link>
          </template>
        </i18n-t>
      </div>
    </section>

    <PageState
      :status="status"
      :error="error"
      :missing-table="missingTable"
      :problem="model?.problem"
      :empty="model?.empty"
      :reload="reload"
      table="history"
      kind="page"
      :loading-text="t('performancePage.loading')"
    >
      <p
        v-if="scopeNote"
        role="note"
        class="mt-8 max-w-3xl rounded-lg border border-line bg-wash p-4 text-ink"
        data-testid="performance-scope-note"
      >
        {{ scopeNote }}
      </p>

      <p v-if="flowsWarning" role="note" class="mt-8 max-w-3xl rounded-lg border border-line bg-wash p-4 text-ink" data-testid="performance-no-inout">
        {{ flowsWarning }}
      </p>

      <div v-if="scopeEmpty" class="mt-10 rounded-xl border border-line bg-wash p-6 text-ink-2" data-testid="performance-scope-empty">
        {{ t('performancePage.scope.empty') }}
      </div>

      <div v-else-if="!result" class="mt-10 rounded-xl border border-line bg-wash p-6 text-ink-2">{{ t('performancePage.periodTooShort') }}</div>

      <template v-else>
        <!-- Ta performance -->
        <section aria-labelledby="titre-performance" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
          <div class="border-b border-line px-4 py-4 sm:px-6">
            <h2 id="titre-performance" class="text-h3 text-ink">{{ t('performancePage.yourPerformance') }}</h2>
            <p class="mt-1 text-sm text-ink-2" aria-live="polite">{{ periodLine }}</p>
          </div>
          <div class="flex flex-col gap-6 p-4 sm:p-6">
            <!-- Même disposition que les chiffres clés de Flow (components/KeyFigures.vue) -->
            <dl class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" :class="inMenuClass" data-testid="performance-kpis">
              <div v-for="kpi in mainKpis" :key="kpi.key" class="min-w-0 rounded-lg border border-line bg-wash p-3 sm:p-4">
                <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
                <dd class="mt-1 break-words text-xl font-bold tabular-nums sm:text-2xl" :class="kpi.tone">{{ kpi.value }}</dd>
                <dd class="mt-1 text-xs text-ink-3 sm:text-sm">{{ kpi.hint }}</dd>
              </div>
            </dl>
            <div>
              <h3 class="text-sm font-semibold text-ink">{{ t('performancePage.breakdown') }}</h3>
              <dl class="mt-2 divide-y divide-line" data-testid="performance-breakdown">
                <div v-for="line in breakdown" :key="line.key" class="flex items-baseline justify-between gap-4 py-2" :class="line.strong ? 'font-semibold text-ink' : 'text-ink-2'">
                  <dt>{{ line.label }}</dt>
                  <dd class="whitespace-nowrap tabular-nums text-ink">{{ line.value }}</dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        <!-- Risque et régularité -->
        <section aria-labelledby="titre-risque" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
          <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-line px-4 py-4 sm:px-6">
            <div>
              <h2 id="titre-risque" class="text-h3 text-ink">{{ t('performancePage.risk') }}</h2>
              <p class="mt-1 text-sm text-ink-2">{{ t('performancePage.riskLead') }}</p>
            </div>
            <div>
              <label for="taux-sans-risque" class="block text-sm font-medium text-ink-2">{{ t('performancePage.riskFree') }}</label>
              <input
                id="taux-sans-risque"
                type="number"
                inputmode="decimal"
                min="-5"
                max="20"
                step="0.1"
                :value="riskFreePct"
                aria-describedby="taux-sans-risque-aide"
                class="mt-1 w-28 rounded-lg border border-line-strong bg-paper px-3 py-2 tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                data-testid="risk-free"
                @change="setRiskFree($event.target.value)"
              />
              <p id="taux-sans-risque-aide" class="mt-1 max-w-xs text-xs text-ink-3">{{ t('performancePage.riskFreeHint') }}</p>
            </div>
          </div>
          <dl class="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3" data-testid="performance-risk">
            <div v-for="kpi in riskKpis" :key="kpi.key" class="rounded-lg border border-line bg-wash p-4" :class="RISK_IN_MENU.includes(kpi.key) ? inMenuClass : ''">
              <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
              <dd class="mt-1 text-xl font-bold tabular-nums" :class="kpi.tone">{{ kpi.value }}</dd>
              <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
            </div>
          </dl>
        </section>

        <!-- Graphiques -->
        <div class="mt-10 space-y-8">
          <template v-for="panel in panels" :key="panel.id">
            <ChartPanel
              v-if="isChartVisible(`performance-${panel.id}`)"
              :id="panel.id"
              :title="panel.title"
              :subtitle="panel.subtitle"
              :summary="panel.summary"
              :chart="panel.chart"
              :height="panel.height"
              :min-width="panel.minWidth"
              :testid="`performance-${panel.id}`"
            />
            <!-- Sous « Patrimoine net et investi » : ta performance face aux ETF de comparaison choisis -->
            <ChartPanel
              v-if="panel.id === 'wealth' && isChartVisible('performance-compare')"
              id="compare"
              :title="t('performancePage.compareTitle')"
              :subtitle="t('performancePage.compareSub')"
              :summary="compare.summary"
              :chart="compare.chart"
              :empty="compare.empty"
              :height="340"
              testid="performance-compare"
            >
              <BenchmarkPicker :loading="benchLoading" />
            </ChartPanel>
          </template>
        </div>

        <p v-if="notes" class="mt-6 max-w-3xl text-sm text-ink-2">{{ notes }}</p>
      </template>

      <section aria-labelledby="titre-lecture" class="mt-12 max-w-3xl border-t border-line pt-6 text-ink-2">
        <h2 id="titre-lecture" class="text-h3 text-ink">{{ t('performancePage.howTitle') }}</h2>
        <ul class="mt-3 list-disc space-y-2 pl-5">
          <li v-for="(line, index) in tList('performancePage.how')" :key="index">{{ line }}</li>
        </ul>
        <i18n-t keypath="performancePage.footer" tag="p" scope="global" class="mt-4">
          <template #sheet>
            <router-link to="/googlesheet" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">Sheet</router-link>
          </template>
        </i18n-t>
      </section>
    </PageState>
  </div>
</template>

<script setup>
import { gapRow, inMenuClass, sideRow, useSideFigures } from '../lib/sideFigures.js'
import PageTabs from '../components/PageTabs.vue'
import { isChartVisible } from '../lib/hiddenCharts.js'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import PageState from '../components/PageState.vue'
import BenchmarkPicker from '../components/charts/BenchmarkPicker.vue'
import ChartPanel from '../components/charts/ChartPanel.vue'
import PeriodPicker from '../components/PeriodPicker.vue'
import SegmentedControl from '../components/ui/SegmentedControl.vue'
import { usePageModel } from '../composables/usePageModel.js'
import { usePeriod } from '../composables/usePeriod.js'
import { DataError } from '../lib/aggregate.js'
import { getBenchmarks } from '../lib/api.js'
import { BENCHMARK_NAMES, alignBenchmark, selectedBenchmarks } from '../lib/benchmarks.js'
import { displayCurrency } from '../lib/displayCurrency.js'
import { BENCHMARK_COLOR, BENCHMARK_DASHES } from '../lib/palette.js'
import { currencyLabel, formatAmount, formatAmountChange, formatDateLong, formatDecimal, formatMonthKey, percent } from '../lib/format.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { MIN_RETURNS, SCOPES, computeReturns, hasUsageSplit, monthKeys, periodPoints, readFlows, readWealth, scopeFlows } from '../lib/returns.js'
import { usageSubtypes } from '../lib/usageWealth.js'
import { comparisonChart, drawdownChart, monthsChart, wealthChart, yearsChart } from '../lib/charts/returns.js'
import { signedPercent2 } from '../lib/snapshot.js'
import { tList } from '../i18n/index.js'

const { t } = useI18n()

// history avec les positions actuelles (mois prochain du serveur) ; inout facultative mais attendue : sans elle, les
// versements ne peuvent pas être mis à part (la page le dit)
const { status, model, error, missingTable, reload } = usePageModel({
  required: [{ name: 'history', projection: true }],
  optional: ['inout'],
  waitOptional: true,
  build: ({ history, inout }) => {
    const wealth = readWealth(history)
    if (wealth.points.length < 2) return { empty: t('performancePage.notEnough') }
    let flows = []
    let flowsProblem = ''
    try {
      flows = readFlows(inout)
    } catch (err) {
      if (!(err instanceof DataError)) throw err
      flowsProblem = err.message
    }
    return { ...wealth, history, inout, flows, hasInout: Boolean(inout), flowsProblem }
  },
})

/* ---------- Patrimoine financier et patrimoine d'usage (préférence du navigateur) ---------- */

// Tout le patrimoine (par défaut), le financier seul ou l'usage seul ; les biens d'usage sont ceux choisis dans
// Snapshot (sous-types du profil, lib/usageWealth.js), reconnus d'après tout history
// Libellés : ceux du patrimoine financier et du patrimoine d'usage de Snapshot (usageWealth)
const SCOPE_LABELS = { all: 'performancePage.scope.all', financial: 'usageWealth.financial', usage: 'usageWealth.usage' }
const SCOPE_OPTIONS = computed(() => SCOPES.map((value) => ({ value, label: t(SCOPE_LABELS[value]) })))
const readScope = () => {
  const saved = readPreference('performanceScope')
  return SCOPES.includes(saved) ? saved : 'all'
}
const savedScope = ref(readScope())
const usageSplit = computed(() => status.value === 'ready' && hasUsageSplit(model.value.history, usageSubtypes.value))
// Sans patrimoine d'usage dans les relevés (ou sans financier), le choix n'a pas de sens : tout le patrimoine
const scope = computed(() => (usageSplit.value ? savedScope.value : 'all'))
function setScope(value) {
  savedScope.value = value
  writePreference('performanceScope', value === 'all' ? null : value)
}

/* ---------- Période (?annee=, ?de=, ?a=) ---------- */

// Relevés du patrimoine suivi (financier ou usage seul) ; tout le patrimoine : ceux du modèle
const scoped = computed(() =>
  status.value === 'ready' && scope.value !== 'all'
    ? readWealth(model.value.history, { scope: scope.value, usageNames: usageSubtypes.value })
    : null,
)
const points = computed(() => (status.value !== 'ready' ? [] : (scoped.value?.points ?? model.value.points)))
// Moins de deux relevés pour ce patrimoine : rien à calculer, la page le dit
const scopeEmpty = computed(() => status.value === 'ready' && scope.value !== 'all' && points.value.length < 2)
// Argent mis ou retiré : tes versements (inout) pour tout le patrimoine ; pour une partie, ses lignes de inout (colonne
// Wealth), sinon ce que history permet de lire (scopeFlows). Colonnes de inout manquantes : la page le dit (flowsProblem)
const scopedFlows = computed(() => {
  if (status.value !== 'ready') return { flows: [], source: 'all' }
  if (!scoped.value) return { flows: model.value.flows, source: 'all' }
  return scopeFlows(scope.value, scoped.value, model.value.flowsProblem ? null : model.value.inout)
})
const flows = computed(() => scopedFlows.value.flows)
// Ce que mesure la page quand elle ne suit qu'une partie du patrimoine
const scopeNote = computed(() => {
  if (status.value !== 'ready' || scope.value === 'all' || scopeEmpty.value) return ''
  if (scopedFlows.value.source === 'inout') return t(`performancePage.scope.${scope.value}SplitNote`)
  if (scopedFlows.value.source === 'all') return t('performancePage.scope.financialInoutNote')
  return t(`performancePage.scope.${scope.value}Note`)
})
const years = computed(() => [...new Set(points.value.map((p) => p.key.slice(0, 4)))].sort().reverse())
const { year, months, range, setYear, setMonths } = usePeriod({
  years: () => years.value,
  monthsOf: (chosen) => monthKeys(points.value).filter((key) => !chosen || key.startsWith(`${chosen}-`)),
})

/* ---------- Taux sans risque (préférence du navigateur) ---------- */

const parseRate = (value) => {
  const n = Number(String(value ?? '').replace(',', '.'))
  return Number.isFinite(n) && n >= -5 && n <= 20 ? n : null
}
const riskFreePct = ref(parseRate(readPreference('riskFree')) ?? 0)
function setRiskFree(value) {
  const n = parseRate(value)
  riskFreePct.value = n ?? 0
  writePreference('riskFree', n ? String(n) : null)
}

/* ---------- Calculs ---------- */

const result = computed(() => {
  if (status.value !== 'ready') return null
  const chosen = periodPoints(points.value, range.value.from, range.value.to)
  return computeReturns(chosen, flows.value, { riskFree: riskFreePct.value / 100 })
})

const pct = (fraction) => (fraction === null || fraction === undefined ? '–' : signedPercent2(fraction))
const toneOf = (value) => (value === null || value === undefined ? 'text-ink' : value < 0 ? 'text-danger' : 'text-ink')

const periodLine = computed(() =>
  result.value ? t('performancePage.range', { from: formatDateLong(result.value.start.iso), to: formatDateLong(result.value.end.iso) }) : '',
)

const mainKpis = computed(() => {
  const r = result.value
  if (!r) return []
  return [
    {
      key: 'invested',
      label: t('performancePage.invested'),
      value: formatAmount(r.invested),
      hint: t('performancePage.investedHint', { start: formatAmount(r.start.value), flows: formatAmount(r.netFlows) }),
      tone: 'text-ink',
    },
    {
      key: 'gain',
      label: t('performancePage.gain'),
      value: formatAmount(r.gain),
      hint: r.gainPct === null ? '' : t('performancePage.gainHint', { pct: pct(r.gainPct) }),
      tone: toneOf(r.gain),
    },
    {
      key: 'irr',
      label: t('performancePage.irr'),
      value: pct(r.irr),
      hint: r.fullYear ? t('performancePage.irrHint') : t('performancePage.needYear'),
      tone: toneOf(r.irr),
    },
    {
      key: 'twr',
      label: t('performancePage.twr'),
      value: pct(r.twr),
      hint: r.twrAnnual === null ? t('performancePage.twrHintShort') : t('performancePage.twrHintAnnual', { pct: pct(r.twrAnnual) }),
      tone: toneOf(r.twr),
    },
  ]
})

const breakdown = computed(() => {
  const r = result.value
  if (!r) return []
  return [
    { key: 'start', label: t('performancePage.valueAt', { date: formatDateLong(r.start.iso) }), value: formatAmount(r.start.value), strong: true },
    // Écarts écrits comme toute variation du site (formatAmountChange) : « +74 396 € », « −1 200 € », « 0 € »
    { key: 'in', label: t('performancePage.deposits'), value: formatAmountChange(r.inflows) },
    { key: 'out', label: t('performancePage.withdrawals'), value: formatAmountChange(-r.outflows) },
    { key: 'gain', label: t('performancePage.gainLine'), value: formatAmountChange(r.gain) },
    { key: 'end', label: t('performancePage.valueAt', { date: formatDateLong(r.end.iso) }), value: formatAmount(r.end.value), strong: true },
  ]
})

// Une sous-période de plus de 45 jours n'est pas « un mois » : ses dates sont écrites en entier
const stepLabel = (step) => {
  const days = (Date.parse(step.to) - Date.parse(step.from)) / 86_400_000
  return days > 45 ? t('performancePage.range', { from: formatDateLong(step.from), to: formatDateLong(step.to) }) : formatMonthKey(step.key)
}

const riskKpis = computed(() => {
  const r = result.value
  if (!r) return []
  const needMore = t('performancePage.needMore', { count: MIN_RETURNS })
  const dd = r.maxDrawdown
  return [
    {
      key: 'drawdown',
      label: t('performancePage.maxDrawdown'),
      value: dd.depth < 0 ? pct(dd.depth) : percent(0),
      hint:
        dd.depth < 0
          ? [
              t('performancePage.range', { from: formatDateLong(dd.peakIso), to: formatDateLong(dd.troughIso) }),
              dd.recoveredIso ? t('performancePage.recovered', { date: formatDateLong(dd.recoveredIso) }) : t('performancePage.notRecovered'),
            ].join(' · ')
          : t('performancePage.noDrawdown'),
      tone: dd.depth < 0 ? 'text-danger' : 'text-ink',
    },
    {
      key: 'volatility',
      label: t('performancePage.volatility'),
      value: r.volatility === null ? '–' : percent(r.volatility),
      hint: r.volatility === null ? needMore : t('performancePage.volatilityHint', { count: r.returnsCount }, r.returnsCount),
      tone: 'text-ink',
    },
    {
      key: 'sharpe',
      label: t('performancePage.sharpe'),
      value: r.sharpe === null ? '–' : formatDecimal(r.sharpe),
      hint: r.sharpe !== null ? t('performancePage.sharpeHint', { rate: percent(r.riskFree) }) : r.fullYear ? needMore : t('performancePage.needYear'),
      tone: toneOf(r.sharpe),
    },
    {
      key: 'best',
      label: t('performancePage.bestMonth'),
      value: r.best ? pct(r.best.rate) : '–',
      hint: r.best ? stepLabel(r.best) : '',
      tone: toneOf(r.best?.rate),
    },
    {
      key: 'worst',
      label: t('performancePage.worstMonth'),
      value: r.worst ? pct(r.worst.rate) : '–',
      hint: r.worst ? stepLabel(r.worst) : '',
      tone: toneOf(r.worst?.rate),
    },
    {
      key: 'positive',
      label: t('performancePage.positiveMonths'),
      value: r.positiveShare === null ? '–' : percent(r.positiveShare),
      hint: t('performancePage.positiveHint', {
        up: r.steps.filter((step) => step.rate > 0).length,
        total: r.returnsCount,
      }),
      tone: 'text-ink',
    },
  ]
})

const panels = computed(() => {
  const r = result.value
  if (!r) return []
  const years = r.years.filter((year) => year.rate !== null)
  const months = r.steps.filter((step) => step.rate !== null)
  return [
    {
      id: 'wealth',
      title: t('performancePage.wealthTitle'),
      subtitle: t('performancePage.wealthSub'),
      summary: t('performancePage.wealthA11y', {
        start: formatAmount(r.start.value),
        end: formatAmount(r.end.value),
        invested: formatAmount(r.invested),
        gain: formatAmount(r.gain),
      }),
      chart: wealthChart(r),
      height: 360,
      minWidth: 0,
    },
    {
      id: 'drawdown',
      title: t('performancePage.drawdownTitle'),
      subtitle: t('performancePage.drawdownSub'),
      summary: t('performancePage.drawdownA11y', { depth: pct(r.maxDrawdown.depth) }),
      chart: drawdownChart(r),
      height: 240,
      minWidth: 0,
    },
    ...(years.length
      ? [
          {
            id: 'years',
            title: t('performancePage.yearsTitle'),
            subtitle: t('performancePage.yearsSub'),
            summary: t('performancePage.yearsA11y', { list: years.map((year) => `${year.year} ${pct(year.rate)}`).join(', ') }),
            chart: yearsChart(r),
            height: 300,
            minWidth: 0,
          },
        ]
      : []),
    ...(months.length
      ? [
          {
            id: 'months',
            title: t('performancePage.monthsTitle'),
            subtitle: t('performancePage.monthsSub'),
            summary: t('performancePage.monthsA11y', {
              count: months.length,
              best: r.best ? `${stepLabel(r.best)} ${pct(r.best.rate)}` : '–',
              worst: r.worst ? `${stepLabel(r.worst)} ${pct(r.worst.rate)}` : '–',
            }),
            chart: monthsChart(r),
            height: 160,
            minWidth: 640, // carte de chaleur : une grille de cases, comme un tableau ; défile sur téléphone
          },
        ]
      : []),
  ]
})

/* ---------- Ta performance face aux ETF de comparaison ---------- */

// Cours demandés au serveur pour la période, les ETF choisis et la devise d'affichage ; une réponse arrivée après un
// autre changement est ignorée
const bench = ref({ key: '', series: [], error: '' })
const benchLoading = ref(false)
const benchKey = computed(() =>
  result.value ? JSON.stringify([selectedBenchmarks.value, displayCurrency.value, result.value.start.iso]) : '',
)
watch(
  benchKey,
  async (key) => {
    if (!key) return
    const [ids, currency, from] = JSON.parse(key)
    benchLoading.value = true
    try {
      const body = await getBenchmarks({ ids, currency, from })
      if (key === benchKey.value) bench.value = { key, series: body.series, error: body.error ? t(`apiErrors.${body.error}`) : '' }
    } catch (err) {
      if (key === benchKey.value) bench.value = { key, series: [], error: err.message }
    } finally {
      if (key === benchKey.value) benchLoading.value = false
    }
  },
  { immediate: true },
)

const compare = computed(() => {
  const r = result.value
  if (!r || bench.value.key !== benchKey.value) return { chart: null, empty: t('benchmarkPicker.loading'), summary: '' }
  const lines = bench.value.series
    .map((item) => ({ id: item.id, name: BENCHMARK_NAMES[item.id], color: BENCHMARK_COLOR, dash: BENCHMARK_DASHES[item.id] ?? 'dashed', ...alignBenchmark(r.series, item.points) }))
    .filter((line) => line.startIso)
  // Sans aucun cours : ta courbe seule, avec la raison en note (c'est la seule courbe de ta performance de la page)
  const chart = comparisonChart(r, lines)
  if (!lines.length) {
    chart.note = t('performancePage.compareEmpty')
    return { chart, empty: '', summary: t('performancePage.compareAloneA11y', { twr: pct(r.twr) }) }
  }
  const last = (line) => line.values[line.values.length - 1]
  chart.note = [
    ...lines
      .filter((line) => line.startIso !== r.start.iso)
      .map((line) => t('performancePage.compareLate', { name: line.name, date: formatDateLong(line.startIso) })),
    bench.value.error,
    t('performancePage.compareSource'),
  ]
    .filter(Boolean)
    .join(' ')
  return {
    chart,
    empty: '',
    summary: t('performancePage.compareA11y', { twr: pct(r.twr), list: lines.map((line) => `${line.name} ${pct(last(line))}`).join(', ') }),
  }
})

const flowsWarning = computed(() => {
  // Une partie du patrimoine sans besoin de inout (scopeFlows) : l'encadré au-dessus dit déjà d'où viennent les versements
  if (status.value !== 'ready' || scopedFlows.value.source !== 'all') return ''
  if (model.value.flowsProblem) return t('performancePage.inoutProblem', { message: model.value.flowsProblem })
  return model.value.hasInout ? '' : t('performancePage.noInout')
})

const notes = computed(() => {
  const r = result.value
  if (!r) return ''
  const first = points.value[0]?.iso
  const before = first ? flows.value.filter((flow) => flow.iso <= first).length : 0
  return [
    model.value.current && r.end.iso === model.value.positionsDate
      ? t('performancePage.currentNote', { date: formatDateLong(model.value.positionsDate) })
      : '',
    r.skipped ? t('performancePage.skippedNote', { count: r.skipped }, r.skipped) : '',
    before && r.start.iso === first ? t('performancePage.flowsBeforeNote', { count: before }, before) : '',
  ]
    .filter(Boolean)
    .join(' ')
})

// Dans le menu de gauche : la performance d'abord, face à l'ETF, puis l'argent ; du risque, l'essentiel
const RISK_IN_MENU = ['drawdown', 'worst', 'positive']
useSideFigures(() => {
  const r = result.value
  if (!r) return null
  const main = Object.fromEntries(mainKpis.value.map((item) => [item.key, item]))
  const toned = (item, extra) => sideRow(item, { negative: item.tone === 'text-danger', ...extra })
  // Le premier ETF choisi dont les cours couvrent toute la période
  const line = bench.value.key === benchKey.value
    ? bench.value.series.map((item) => ({ name: BENCHMARK_NAMES[item.id], ...alignBenchmark(r.series, item.points) })).find((item) => item.startIso === r.start.iso)
    : null
  return {
    period: t('sideFigures.range', { from: formatMonthKey(r.start.iso.slice(0, 7)), to: formatMonthKey(r.end.iso.slice(0, 7)) }),
    rows: [
      toned(main.twr),
      line ? gapRow(r.twr, line.values[line.values.length - 1], line.name) : null,
      toned(main.irr),
      toned(main.gain),
      toned(main.invested),
      { key: 'risk', heading: t('performancePage.risk') },
      ...riskKpis.value.filter((item) => RISK_IN_MENU.includes(item.key)).map((item) => toned(item)),
    ].filter(Boolean),
  }
})
</script>
