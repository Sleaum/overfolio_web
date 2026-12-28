<!--
  Page « Month review » (/charts/month-review) : le bilan d'un mois, sur une page (lib/monthReview.js). Le même que celui
  d'une année (Annual review), avec le détail de ce qui a bougé.
  1. Le mois en chiffres (components/KeyFigures.vue) : patrimoine net à l'arrivée, variation, versements nets, gain.
  2. Les alertes du mois (components/MonthReviewAlerts.vue, lib/monthReviewAlerts.js) : fix:, warn:, info:.
  3. Ton patrimoine d'un mois à l'autre (components/PeriodWealth.vue) : net, financier, d'usage, brut.
  4. Ce qui a changé, par sous-type puis par ticker (components/MonthVariations.vue).
  5. Ce qu'il faut retenir (components/MonthHighlights.vue) : ce qui a aidé, ce qui a pesé, tes achats et tes ventes.
  6. D'où vient la variation : versements, retraits, impôts, gain (components/MonthBridge.vue).
  7. Ta performance du mois : son rang parmi tous tes mois, celle de l'année, l'ETF choisi sur Performance.
  Le mois est gardé dans l'adresse (?mois=2026-11) ; à l'ouverture, le mois le plus récent. Toujours en net, comme
  Performance. Tables : history (positions actuelles comprises) obligatoire ; inout et portfolio facultatives.
-->
<template>
  <div>
    <PageTabs page="month-review" />
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.monthReview') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('monthReview.lead') }}</p>
    </header>

    <PageState
      :status="status"
      :error="error"
      :missing-table="missingTable"
      :problem="model?.problem"
      :empty="model?.empty"
      :reload="reload"
      table="history"
      kind="page"
      :loading-text="t('monthReview.loading')"
    >
      <!-- Mois du bilan : la liste, et un mois avant ou après -->
      <div class="mt-8 flex flex-wrap items-end gap-x-6 gap-y-3">
        <div>
          <label for="mois-bilan" class="block text-sm font-medium text-ink">{{ t('monthReview.month') }}</label>
          <div class="mt-1.5 flex items-center gap-2">
            <button type="button" :class="STEP" :disabled="!older" :aria-label="t('monthReview.previous')" data-pdf-ignore data-testid="month-previous" @click="month = older">
              <svg viewBox="0 0 20 20" :class="ICON" fill="none" stroke="currentColor" aria-hidden="true"><path d="M12 5l-5 5 5 5" /></svg>
            </button>
            <AppSelect id="mois-bilan" v-model="month" size="lg" display="block" class="w-40" data-testid="month-select">
              <option v-for="option in months" :key="option" :value="option">{{ formatMonthKey(option) }}</option>
            </AppSelect>
            <button type="button" :class="STEP" :disabled="!newer" :aria-label="t('monthReview.next')" data-pdf-ignore data-testid="month-next" @click="month = newer">
              <svg viewBox="0 0 20 20" :class="ICON" fill="none" stroke="currentColor" aria-hidden="true"><path d="M8 5l5 5-5 5" /></svg>
            </button>
          </div>
        </div>
        <!-- PDF de cette page seule, telle qu'elle s'affiche (le bouton n'y figure pas) -->
        <AppButton variant="secondary" data-pdf-ignore data-testid="month-pdf" :disabled="pdfExport.running" :aria-busy="pdfExport.running" @click="downloadPdf">
          {{ pdfExport.running ? t('monthReview.pdf.running') : t('monthReview.pdf.button') }}
        </AppButton>
        <p v-if="review" class="w-full max-w-2xl text-sm text-ink-3" aria-live="polite" data-testid="month-range">
          {{ t('annualReview.range', { from: formatDateLong(review.start.iso), to: formatDateLong(review.end.iso) }) }}
          <template v-if="review.inProgress">{{ ' ' + t('monthReview.inProgress') }}</template>
        </p>
      </div>

      <template v-if="review">
        <!-- 1. Le mois en chiffres -->
        <KeyFigures
          class="mt-8"
          :class="inMenuClass"
          :title="t('monthReview.figures.title')"
          :lead="t('monthReview.figures.lead')"
          :items="monthFigures"
          title-id="titre-mois-chiffres"
          testid="month-figures"
        >
          <p v-if="!review.flowsKnown" class="px-4 pb-4 text-sm text-ink-2 sm:px-6" data-testid="month-no-inout">{{ t('annualReview.noInout') }}</p>
        </KeyFigures>

        <!-- 2. Alertes du mois -->
        <MonthReviewAlerts class="mt-10" :review="review" :history="history.data.value" :inout="inout.data.value" :portfolio="portfolio.data.value" :current="month === months[0]" :today="today" />

        <!-- 3. Patrimoine d'un mois à l'autre : net, dont financier et dont d'usage, brut -->
        <PeriodWealth
          class="mt-10"
          :review="review"
          :portfolio="portfolio.data.value"
          :title="t('monthReview.wealth.title')"
          :lead="t('monthReview.wealth.lead')"
          title-id="titre-mois-patrimoine"
          testid="month-wealth"
        />

        <!-- 4. Par sous-type, puis par ticker -->
        <MonthVariations class="mt-10" :sides="review.sides" />

        <!-- 5. Ce qu'il faut retenir -->
        <MonthHighlights class="mt-10" :review="review" />

        <!-- 6. D'où vient la variation du mois -->
        <section aria-labelledby="titre-mois-pont" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
          <div class="border-b border-line px-4 py-4 sm:px-6">
            <h2 id="titre-mois-pont" class="text-h3 text-ink">{{ t('monthReview.bridge.title') }}</h2>
            <p class="mt-1 text-sm text-ink-2">{{ t('monthReview.bridge.lead') }}</p>
          </div>
          <div class="px-4 py-2 sm:px-6">
            <MonthBridge :bridge="review" rubric="monthReview.bridge" />
          </div>
          <p v-if="review.rest !== null" class="border-t border-line px-4 py-3 text-sm text-ink-2 sm:px-6" data-testid="month-gain-split">
            {{ t('monthReview.bridge.split', { price: formatAmountChange(review.priceGain), rest: formatAmountChange(review.rest) }) }}
          </p>
        </section>

        <!-- 7. Ta performance du mois, face à tes autres mois et à l'ETF de comparaison -->
        <template v-if="returnFigures.length">
          <KeyFigures
            class="mt-10"
            :class="inMenuClass"
            :title="t('monthReview.returns.title')"
            :lead="t('monthReview.returns.lead')"
            :items="returnFigures"
            title-id="titre-mois-performance"
            testid="month-returns"
          />
          <p class="mt-3 text-sm text-ink-3" :class="inMenuClass">
            {{ t('monthReview.returns.more') }}
            <router-link to="/charts/performance" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.performance }}</router-link>
          </p>
        </template>
      </template>
    </PageState>
  </div>
</template>

<script setup>
import { gapRow, inMenuClass, sideRow, useSideFigures } from '../lib/sideFigures.js'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import KeyFigures from '../components/KeyFigures.vue'
import MonthBridge from '../components/MonthBridge.vue'
import MonthHighlights from '../components/MonthHighlights.vue'
import MonthReviewAlerts from '../components/MonthReviewAlerts.vue'
import MonthVariations from '../components/MonthVariations.vue'
import PageState from '../components/PageState.vue'
import PageTabs from '../components/PageTabs.vue'
import PeriodWealth from '../components/PeriodWealth.vue'
import AppButton from '../components/ui/AppButton.vue'
import AppSelect from '../components/ui/AppSelect.vue'
import { useBenchmarkReturn } from '../composables/useBenchmarkReturn.js'
import { usePageModel } from '../composables/usePageModel.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { formatAmount, formatAmountChange, formatChange, formatDateLong, formatMonthKey } from '../lib/format.js'
import { monthReview, reviewMonths } from '../lib/monthReview.js'
import { exportPage, pdfExport } from '../lib/pdfExport.js'
import { netSplit } from '../lib/annualReview.js'
import { splitText } from '../lib/flowWealth.js'
import { readWealth } from '../lib/returns.js'
import { usageSubtypes } from '../lib/usageWealth.js'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const STEP =
  'inline-flex h-11 w-11 items-center justify-center rounded-lg border border-line-strong bg-paper text-ink-2 hover:bg-wash hover:text-ink disabled:cursor-not-allowed disabled:opacity-40'
const ICON = 'h-5 w-5 [stroke-linecap:round] [stroke-linejoin:round] [stroke-width:2]'

// history avec les positions actuelles ; inout facultative mais attendue (versements, retraits et impôts)
const { status, model, error, missingTable, tables, reload } = usePageModel({
  required: [{ name: 'history', projection: true }],
  optional: ['inout', 'portfolio'],
  waitOptional: true,
  build: ({ history }) => {
    const wealth = readWealth(history)
    return wealth.points.length < 2 ? { empty: t('monthReview.notEnough') } : { wealth }
  },
})
const { history, inout, portfolio } = tables

// Mois choisi, gardé dans l'adresse (?mois=2026-11) ; absent ou inconnu : le plus récent, celui des alertes en cours
const today = new Date().toISOString().slice(0, 10)
const months = computed(() => (status.value === 'ready' ? reviewMonths(model.value.wealth.points) : []))
const month = computed({
  get: () => {
    const asked = String(route.query.mois ?? '')
    if (months.value.includes(asked)) return asked
    return months.value[0] ?? ''
  },
  set: (value) => router.replace({ query: { ...route.query, mois: value } }),
})
const position = computed(() => months.value.indexOf(month.value)) // du plus récent au plus ancien
const older = computed(() => months.value[position.value + 1] ?? '')
const newer = computed(() => months.value[position.value - 1] ?? '')

const review = computed(() =>
  status.value === 'ready' ? monthReview(history.data.value, inout.data.value, month.value, usageSubtypes.value, today) : null,
)

// 1. Le mois en chiffres
const monthFigures = computed(() => {
  const r = review.value
  if (!r) return []
  const items = [
    {
      key: 'end',
      label: t('annualReview.figures.end', { date: formatDateLong(r.end.iso) }),
      value: formatAmount(r.end.value),
      hint: t('annualReview.figures.endHint', { date: formatDateLong(r.start.iso), amount: formatAmount(r.start.value) }),
    },
    {
      key: 'change',
      label: t('monthReview.figures.change'),
      value: formatAmountChange(r.change),
      negative: r.change < 0,
      hint: r.start.value > 0 ? t('monthReview.figures.changeHint', { pct: formatChange(r.change / r.start.value) }) : '',
    },
  ]
  if (r.flows) {
    items.push(
      {
        key: 'flows',
        label: t('annualReview.figures.flows'),
        value: formatAmountChange(r.flows.inflows - r.flows.outflows - r.flows.taxes),
        hint: [t('annualReview.figures.flowsHint', {
          inflows: formatAmount(r.flows.inflows),
          outflows: formatAmount(r.flows.outflows),
          taxes: formatAmount(r.flows.taxes),
        }), splitText(netSplit(r.flows))].filter(Boolean).join(' · '),
      },
      {
        key: 'gain',
        label: t('annualReview.figures.gain'),
        value: formatAmountChange(r.gain),
        negative: r.gain < 0,
        hint: t('annualReview.figures.gainHint'),
      },
    )
  }
  return items
})

// 7. Performance du mois : la même mesure que Performance, puis l'ETF choisi là-bas sur la même période
const { name: benchName, rate: benchRate, error: benchError } = useBenchmarkReturn(review)
const returnFigures = computed(() => {
  const r = review.value
  const own = r?.performance
  if (!own) return []
  const items = [
    { key: 'month', label: t('monthReview.returns.month'), value: formatChange(own.rate), negative: own.rate < 0, hint: t(`monthReview.returns.${own.scope}`) },
    {
      key: 'rank',
      label: t('monthReview.returns.rank'),
      value: t('monthReview.returns.rankValue', { rank: own.rank, count: own.count }),
      hint: t('monthReview.returns.rankHint', { average: formatChange(own.average) }),
    },
  ]
  if (own.year) {
    items.push({
      key: 'year',
      label: t('monthReview.returns.year', { year: r.key.slice(0, 4) }),
      value: formatChange(own.year.rate),
      negative: own.year.rate < 0,
      hint: t('monthReview.returns.yearHint', { from: formatDateLong(own.year.from), to: formatDateLong(r.end.iso) }),
    })
  }
  items.push({
    key: 'benchmark',
    label: t('monthReview.returns.benchmark', { name: benchName.value }),
    value: benchRate.value === null ? '–' : formatChange(benchRate.value),
    negative: benchRate.value !== null && benchRate.value < 0,
    hint: benchRate.value === null ? benchError.value || t('monthReview.returns.benchmarkNone') : t('monthReview.returns.benchmarkHint'),
  })
  return items
})

// PDF de cette page seule : « Overfolio bilan nov. 2026 » (nom traduit), photographiée telle qu'elle s'affiche
const downloadPdf = () => exportPage(router, t('monthReview.pdf.file', { month: formatMonthKey(month.value) }))

// Les mêmes chiffres, dans le menu de gauche : combien, ce qui a changé (versé et gagné), puis la performance
useSideFigures(() => {
  const r = review.value
  if (!r) return null
  const [end, change, flows, gain] = monthFigures.value
  const own = Object.fromEntries(returnFigures.value.map((item) => [item.key, item]))
  return {
    period: formatMonthKey(r.key),
    rows: [
      sideRow(end, { label: t('sideFigures.netWorth') }),
      sideRow(change, { label: t('sideFigures.change') }),
      sideRow(flows, { label: t('sideFigures.paid'), sub: true }),
      sideRow(gain, { label: t('sideFigures.gained'), sub: true }),
      sideRow(own.month, { label: t('sideFigures.performance'), hint: own.rank && `${own.rank.label} : ${own.rank.value}` }),
      gapRow(r.performance?.rate, benchRate.value, benchName.value),
      sideRow(own.year),
    ].filter(Boolean),
    note: r.flowsKnown ? '' : t('annualReview.noInout'),
  }
})
</script>
