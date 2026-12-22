<!--
  Page « Annual review » (/charts/annual-review) : le bilan chiffré d'une année civile, sur une page (lib/annualReview.js).
  1. L'année en chiffres (components/KeyFigures.vue) : patrimoine net à l'arrivée, variation de l'année, versements
     nets, gain de tes placements.
  2. Ton patrimoine d'une fin d'année à l'autre : net, dont financier et dont d'usage (résidence, voiture… : sous-types
     choisis sous le menu de Charts, lien vers #patrimoine-usage), brut, avec l'écart.
  3. D'où vient la variation de l'année : départ, versements, retraits, impôts, gain, arrivée (components/MonthBridge.vue).
  4. Les revenus de tes placements (components/AnnualIncome.vue, onglet facultatif income) : dividendes, loyers,
     intérêts, mois par mois, par type et par source.
  5. Les frais de tes placements (components/AnnualFees.vue, colonne facultative Fees) : estimés relevé par relevé.
  6. Ta performance de l'année : TWR, IRR, perte maximale, et l'ETF de comparaison choisi sur Performance
     (lib/benchmarks.js, GET /api/benchmarks/).
  7. Ta répartition face à ta cible (components/TargetGap.vue, comme Snapshot) : aujourd'hui, ce qu'il faudrait déplacer.
  8. Ton objectif (lib/goal.js) et la chance de l'atteindre : la simulation de Monte Carlo avec les réglages de sa page
     (lib/monteCarloSettings.js : mêmes tirages, même graine, donc la même chance), calculée dans un Web Worker.
  9. Tes décisions pour l'année suivante : une note par année, gardée sur ton profil (lib/annualNotes.js), enregistrée
     peu après la frappe et en quittant le champ.
  En haut, « Télécharger le bilan en PDF » : cette page seule, telle qu'elle s'affiche (exportPage de lib/pdfExport.js).
  Toujours en net, comme Performance (le bouton Brut / Net ne la change pas) ; la ligne « brut » donne tes actifs.
  Tables : history (positions actuelles comprises) obligatoire ; inout et portfolio facultatives mais attendues ;
  income facultative, lue par AnnualIncome.vue ; stock facultative, lue par AnnualFees.vue.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.annualReview') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('annualReview.lead') }}</p>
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
      :loading-text="t('annualReview.loading')"
    >
      <!-- Année du bilan -->
      <div class="mt-8 flex flex-wrap items-end gap-x-6 gap-y-3">
        <div class="w-40">
          <label for="annee-bilan" class="block text-sm font-medium text-ink">{{ t('annualReview.year') }}</label>
          <AppSelect id="annee-bilan" v-model="year" size="lg" display="block" class="mt-1.5" data-testid="annual-year">
            <option v-for="option in years" :key="option" :value="option">{{ option }}</option>
          </AppSelect>
        </div>
        <!-- PDF de cette page seule, telle qu'elle s'affiche (le bouton n'y figure pas) -->
        <AppButton
          v-if="review"
          variant="secondary"
          data-pdf-ignore
          data-testid="annual-pdf"
          :disabled="pdfExport.running"
          :aria-busy="pdfExport.running"
          @click="downloadPdf"
        >
          {{ pdfExport.running ? t('annualReview.pdf.running') : t('annualReview.pdf.button') }}
        </AppButton>
        <p v-if="review" class="w-full max-w-2xl text-sm text-ink-3" aria-live="polite">
          {{ t('annualReview.range', { from: formatDateLong(review.start.iso), to: formatDateLong(review.end.iso) }) }}
          <template v-if="!review.complete">{{ ' ' + t('annualReview.inProgress') }}</template>
        </p>
      </div>

      <p v-if="!review" class="mt-8 rounded-xl border border-line bg-paper p-6 text-ink-2" data-testid="annual-empty">
        {{ t('annualReview.noStart', { year }) }}
      </p>

      <template v-else>
        <!-- 1. L'année en chiffres -->
        <KeyFigures
          class="mt-8"
          :title="t('annualReview.figures.title', { year: review.year })"
          :lead="t('annualReview.figures.lead')"
          :items="yearFigures"
          title-id="titre-annee-chiffres"
          testid="annual-figures"
        >
          <p v-if="!review.flowsKnown" class="px-4 pb-4 text-sm text-ink-2 sm:px-6">{{ t('annualReview.noInout') }}</p>
          <!-- Mois de liberté gagnés : la hausse du financier en mois de dépenses (Models > FIRE, lib/freedomMonths.js) -->
          <p v-if="freedom" class="mx-4 mb-4 rounded-lg bg-accent-wash px-4 py-3 text-sm text-ink sm:mx-6" data-testid="annual-freedom">
            <span class="font-semibold">{{ t('annualReview.freedom.title', { months: formatDecimal(freedom.months) }) }}</span>
            {{ freedomText }}
            <router-link to="/models/fire" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ t('annualReview.freedom.link', { menu: MENU_NAMES.fire }) }}</router-link>
          </p>
        </KeyFigures>

        <!-- 2. Patrimoine d'une fin d'année à l'autre : net, dont financier et dont d'usage, brut -->
        <section aria-labelledby="titre-annee-patrimoine" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
          <div class="border-b border-line px-4 py-4 sm:px-6">
            <h2 id="titre-annee-patrimoine" class="text-h3 text-ink">{{ t('annualReview.wealth.title') }}</h2>
            <p class="mt-1 text-sm text-ink-2">{{ t('annualReview.wealth.lead') }}</p>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[34rem] border-collapse text-sm" data-testid="annual-wealth">
              <caption class="sr-only">{{ t('annualReview.wealth.title') }}</caption>
              <thead>
                <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
                  <th scope="col" class="px-4 py-3 sm:px-6"></th>
                  <th scope="col" class="px-3 py-3 text-right">{{ formatDateLong(review.start.iso) }}</th>
                  <th scope="col" class="px-3 py-3 text-right">{{ formatDateLong(review.end.iso) }}</th>
                  <th scope="col" class="px-4 py-3 text-right sm:px-6">{{ t('annualReview.wealth.change') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in wealthRows" :key="row.key" class="border-b border-line last:border-b-0" :data-testid="`annual-wealth-${row.key}`">
                  <!-- Financier et usage : les deux parts du net, en retrait sous lui -->
                  <th scope="row" class="py-2.5 pr-4 text-left font-medium text-ink" :class="row.part ? 'pl-8 sm:pl-10' : 'pl-4 sm:pl-6'">
                    <span v-if="row.part" class="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" :class="row.swatch" aria-hidden="true"></span>{{ row.label }}
                    <span class="block text-xs font-normal text-ink-3">{{ row.hint }}</span>
                  </th>
                  <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(row.start) }}</td>
                  <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(row.end) }}</td>
                  <td class="px-4 py-2.5 text-right tabular-nums sm:px-6" :class="row.end - row.start < 0 ? 'text-danger' : 'text-ink'">
                    <span class="font-semibold">{{ formatAmountChange(row.end - row.start) }}</span>
                    <span class="block text-xs">{{ row.start > 0 ? formatChange(row.end / row.start - 1) : '–' }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <!-- Ce qui compte comme usage : choisi sous le menu de Charts (même page), le même pour toutes les années du bilan -->
          <p v-if="hasUsageRows" class="border-t border-line px-4 py-3 text-sm text-ink-2 sm:px-6" data-testid="annual-usage-note">
            {{ t('annualReview.wealth.usageNote') }}
            {{ usageFound.length ? t('annualReview.wealth.usageChosen', { subtypes: usageFound.join(', ') }) : t('annualReview.wealth.usageNone') }}
            <router-link :to="{ hash: '#patrimoine-usage' }" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">
              {{ t('annualReview.wealth.usageLink') }}
            </router-link>
          </p>
        </section>

        <!-- 3. D'où vient la variation de l'année -->
        <section aria-labelledby="titre-annee-pont" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
          <div class="border-b border-line px-4 py-4 sm:px-6">
            <h2 id="titre-annee-pont" class="text-h3 text-ink">{{ t('annualReview.bridge.title') }}</h2>
            <p class="mt-1 text-sm text-ink-2">{{ t('annualReview.bridge.lead') }}</p>
          </div>
          <div class="px-4 py-2 sm:px-6">
            <MonthBridge :bridge="review" rubric="annualReview.bridge" />
          </div>
        </section>

        <!-- 4. Les revenus de tes placements (onglet facultatif income) -->
        <AnnualIncome
          class="mt-10"
          :year="review.year"
          :months="incomeMonths"
          :base="incomeBase.amount"
          :base-kind="incomeBase.kind"
          :base-date="review.start.iso"
        />

        <!-- 5. Les frais de tes placements (colonne facultative Fees) -->
        <AnnualFees class="mt-10" :history="history.data.value" :portfolio="portfolio.data.value" :dates="review.dates" :year="review.year" />

        <!-- 6. Ta performance de l'année, face à l'ETF de comparaison -->
        <KeyFigures
          class="mt-10"
          :title="t('annualReview.returns.title', { year: review.year })"
          :lead="t('annualReview.returns.lead')"
          :items="returnFigures"
          title-id="titre-annee-performance"
          testid="annual-returns"
        />
        <p class="mt-3 text-sm text-ink-3">
          {{ t('annualReview.returns.more') }}
          <router-link to="/charts/performance" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.performance }}</router-link>
        </p>

        <!-- 7. Ta répartition d'aujourd'hui face à ta cible (le même bloc que Snapshot) -->
        <TargetGap v-if="portfolio.data.value" class="mt-10" :portfolio="portfolio.data.value" />

        <!-- 8. Ton objectif et la chance de l'atteindre (Monte Carlo, réglages de sa page) -->
        <KeyFigures
          v-if="goalFigures.length"
          class="mt-10"
          :title="t('annualReview.goal.title')"
          :lead="t('annualReview.goal.lead', { runs: formatNumber(RUNS) })"
          :items="goalFigures"
          title-id="titre-annee-objectif"
          testid="annual-goal"
        >
          <p class="px-4 pb-4 text-sm text-ink-3 sm:px-6">
            {{ profileHasGoal ? t('annualReview.goal.fromProfile') : t('annualReview.goal.proposed') }}
            <router-link to="/simulation" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.monteCarlo }}</router-link>
          </p>
        </KeyFigures>

        <!-- 9. Tes décisions pour l'année suivante (profil) -->
        <section aria-labelledby="titre-annee-decisions" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="annual-notes">
          <div class="border-b border-line px-4 py-4 sm:px-6">
            <h2 id="titre-annee-decisions" class="text-h3 text-ink">{{ t('annualReview.notes.title', { year: Number(review.year) + 1 }) }}</h2>
            <p class="mt-1 text-sm text-ink-2">{{ t('annualReview.notes.lead') }}</p>
          </div>
          <div class="p-4 sm:p-6">
            <label for="annee-decisions" class="sr-only">{{ t('annualReview.notes.title', { year: Number(review.year) + 1 }) }}</label>
            <textarea
              id="annee-decisions"
              v-model="draft"
              rows="6"
              :maxlength="MAX_NOTE_LENGTH"
              :placeholder="t('annualReview.notes.placeholder')"
              class="w-full rounded-lg border border-line-strong bg-paper px-3 py-2 text-ink placeholder:text-ink-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              @input="scheduleSave"
              @blur="saveNow"
            ></textarea>
            <p class="mt-2 text-sm" :class="annualNotesError ? 'text-danger' : 'text-ink-3'" role="status" aria-live="polite">
              {{ annualNotesError || noteState }}
            </p>
          </div>
        </section>
      </template>
    </PageState>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppSelect from '../components/ui/AppSelect.vue'
import AppButton from '../components/ui/AppButton.vue'
import KeyFigures from '../components/KeyFigures.vue'
import AnnualIncome from '../components/AnnualIncome.vue'
import AnnualFees from '../components/AnnualFees.vue'
import MonthBridge from '../components/MonthBridge.vue'
import PageState from '../components/PageState.vue'
import TargetGap from '../components/TargetGap.vue'
import { usePageModel } from '../composables/usePageModel.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { annualReview, defaultYear, reviewYears } from '../lib/annualReview.js'
import { getBenchmarks } from '../lib/api.js'
import { BENCHMARK_NAMES, alignBenchmark, selectedBenchmarks } from '../lib/benchmarks.js'
import { displayCurrency } from '../lib/displayCurrency.js'
import { formatAmount, formatAmountChange, formatChange, formatDateLong, formatDecimal, formatMonthYear, formatNumber, percent } from '../lib/format.js'
import { budgetSavings } from '../lib/budgetSavings.js'
import { fireSettings } from '../lib/fireSettings.js'
import { freedomMonths } from '../lib/freedomMonths.js'
import { profileGoal } from '../lib/goal.js'
import { RUNS, loadMonteCarloSettings, monteCarloParams, monteCarloStart } from '../lib/monteCarloSettings.js'
import { resolvePlan } from '../lib/plan.js'
import { legacyPlan } from '../lib/planLegacy.js'
import { readPlanSheet } from '../lib/planSheet.js'
import { MAX_NOTE_LENGTH, annualNotes, annualNotesError, saveNote } from '../lib/annualNotes.js'
import { readWealth } from '../lib/returns.js'
import { exportPage, pdfExport } from '../lib/pdfExport.js'
import { useRouter } from 'vue-router'
import { splitUsage, usageSubtypes } from '../lib/usageWealth.js'

const { t } = useI18n()
const router = useRouter()

// history avec les positions actuelles ; inout facultative mais attendue (versements, retraits et impôts)
const { status, model, error, missingTable, tables, reload } = usePageModel({
  required: [{ name: 'history', projection: true }],
  optional: ['inout', 'portfolio', 'budget'],
  waitOptional: true,
  build: ({ history }) => {
    const { points } = readWealth(history)
    if (points.length < 2) return { empty: t('annualReview.notEnough') }
    return { points }
  },
})
const { history, inout, portfolio, budget } = tables

const today = new Date().toISOString().slice(0, 10)
const years = computed(() => (status.value === 'ready' ? reviewYears(model.value.points) : []))
const chosen = ref('')
const year = computed({
  get: () => chosen.value || defaultYear(years.value, model.value?.points, today),
  set: (value) => {
    chosen.value = value
  },
})

const review = computed(() =>
  status.value === 'ready' ? annualReview(history.data.value, inout.data.value, year.value, usageSubtypes.value) : null,
)

// 1. L'année en chiffres
const yearFigures = computed(() => {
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
      label: t('annualReview.figures.change'),
      value: formatAmountChange(r.change),
      negative: r.change < 0,
      hint: r.start.value > 0 ? t('annualReview.figures.changeHint', { pct: formatChange(r.change / r.start.value) }) : '',
    },
  ]
  if (r.flows) {
    const net = r.flows.inflows - r.flows.outflows - r.flows.taxes
    items.push(
      {
        key: 'flows',
        label: t('annualReview.figures.flows'),
        value: formatAmountChange(net),
        hint: t('annualReview.figures.flowsHint', {
          inflows: formatAmount(r.flows.inflows),
          outflows: formatAmount(r.flows.outflows),
          taxes: formatAmount(r.flows.taxes),
        }),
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

// Mois de liberté gagnés : la hausse du patrimoine financier (sinon du net) en mois de tes dépenses, celles de
// Models > FIRE (profil fire), sinon 12 fois celles de l'onglet budget ; rien sans dépenses
const yearExpenses = computed(() => {
  if (typeof fireSettings.value.expenses === 'number') return fireSettings.value.expenses
  try {
    const month = budget.data.value ? budgetSavings(budget.data.value) : null
    return month?.expenses > 0 ? month.expenses * 12 : null
  } catch {
    return null
  }
})
const freedom = computed(() => {
  const r = review.value
  if (!r || !yearExpenses.value) return null
  const { start, end } = r.wealth
  const growth = start.financial !== null && end.financial !== null ? end.financial - start.financial : r.change
  return freedomMonths({ growth, gain: r.flows ? r.gain : null, expenses: yearExpenses.value })
})
const freedomText = computed(() => {
  const r = review.value
  const { start, end } = r.wealth
  const financial = start.financial !== null && end.financial !== null
  const text = t(financial ? 'annualReview.freedom.text' : 'annualReview.freedom.textNet', { expenses: formatAmount(yearExpenses.value) })
  return freedom.value.fromGain === null ? text : `${text} ${t('annualReview.freedom.fromGain', { months: formatDecimal(freedom.value.fromGain) })}`
})

// 2. Net, dont financier et dont d'usage (net moins financier : les deux parts du net), puis brut
const wealthRows = computed(() => {
  const r = review.value
  if (!r) return []
  const { start, end } = r.wealth
  const rows = [{ key: 'net', label: t('annualReview.wealth.net'), hint: t('annualReview.wealth.netHint'), start: r.start.value, end: r.end.value }]
  if (start.financial !== null && end.financial !== null) {
    rows.push(
      {
        key: 'financial',
        part: true,
        swatch: 'bg-accent',
        label: t('annualReview.wealth.financial'),
        hint: t('annualReview.wealth.financialHint'),
        start: start.financial,
        end: end.financial,
      },
      {
        key: 'usage',
        part: true,
        swatch: 'bg-usage',
        label: t('annualReview.wealth.usage'),
        hint: t('annualReview.wealth.usageHint'),
        start: start.net - start.financial,
        end: end.net - end.financial,
      },
    )
  }
  rows.push({ key: 'gross', label: t('annualReview.wealth.gross'), hint: t('annualReview.wealth.grossHint'), start: start.gross, end: end.gross })
  return rows
})
const hasUsageRows = computed(() => wealthRows.value.some((row) => row.key === 'usage'))
// Sous-types d'usage présents dans tes positions actuelles, tels qu'écrits dans la feuille (pas toute la liste par défaut)
const usageFound = computed(() => splitUsage(portfolio.data.value, usageSubtypes.value, 'net')?.subtypes ?? [])

// 4. Revenus : mois couverts (une année en cours : ceux déjà écoulés) ; rendement sur le patrimoine financier de départ
const incomeMonths = computed(() => {
  const r = review.value
  return !r || r.complete ? 12 : Math.max(1, Number(r.end.iso.slice(5, 7)))
})
const incomeBase = computed(() => {
  const start = review.value?.wealth.start
  if (!start) return { amount: null, kind: 'financial' }
  return start.financial !== null && start.financial > 0 ? { amount: start.financial, kind: 'financial' } : { amount: start.gross, kind: 'gross' }
})

// 6. Performance : l'ETF choisi sur Performance (le premier), sur la même période ; une réponse en retard est ignorée
const benchId = computed(() => selectedBenchmarks.value[0] ?? 'msciWorld')
const bench = ref({ key: '', points: null, error: '' })
const benchKey = computed(() => (review.value ? JSON.stringify([benchId.value, displayCurrency.value, review.value.start.iso]) : ''))
watch(
  benchKey,
  async (key) => {
    if (!key) return
    const [id, currency, from] = JSON.parse(key)
    try {
      const body = await getBenchmarks({ ids: [id], currency, from })
      if (key === benchKey.value) bench.value = { key, points: body.series?.[0]?.points ?? null, error: body.error ? t(`apiErrors.${body.error}`) : '' }
    } catch (err) {
      if (key === benchKey.value) bench.value = { key, points: null, error: err.message }
    }
  },
  { immediate: true },
)
const benchPerf = computed(() => {
  const r = review.value
  if (!r || bench.value.key !== benchKey.value || !bench.value.points?.length) return null
  const aligned = alignBenchmark([r.start, r.end], bench.value.points)
  return aligned.startIso === r.start.iso ? aligned.values[1] : null
})

const returnFigures = computed(() => {
  const r = review.value?.returns
  if (!r) return []
  const dd = r.maxDrawdown
  return [
    { key: 'twr', label: t('annualReview.returns.twr'), value: formatChange(r.twr), negative: r.twr < 0, hint: t('annualReview.returns.twrHint') },
    { key: 'irr', label: t('annualReview.returns.irr'), value: r.irr === null ? '–' : formatChange(r.irr), negative: r.irr < 0, hint: r.fullYear ? t('annualReview.returns.irrHint') : t('performancePage.needYear') },
    {
      key: 'drawdown',
      label: t('annualReview.returns.drawdown'),
      value: formatChange(dd.depth),
      negative: dd.depth < 0,
      hint: dd.depth < 0 ? t('annualReview.returns.drawdownHint', { from: formatDateLong(dd.peakIso), to: formatDateLong(dd.troughIso) }) : t('annualReview.returns.noDrawdown'),
    },
    {
      key: 'benchmark',
      label: t('annualReview.returns.benchmark', { name: BENCHMARK_NAMES[benchId.value] }),
      value: benchPerf.value === null ? '–' : formatChange(benchPerf.value),
      negative: benchPerf.value !== null && benchPerf.value < 0,
      hint:
        benchPerf.value === null
          ? bench.value.error || t('annualReview.returns.benchmarkNone')
          : t('annualReview.returns.benchmarkHint', { twr: formatChange(r.twr) }),
    },
  ]
})

// 8. Ton objectif : la simulation de Monte Carlo de ton plan (lib/plan.js), sur ta répartition d'aujourd'hui, avec les
// réglages avancés de sa page
const planSheet = computed(() =>
  status.value === 'ready' && portfolio.data.value
    ? readPlanSheet({ portfolio: portfolio.data.value, inout: inout.data.value, history: history.data.value, usage: usageSubtypes.value, today })
    : null,
)
const plan = computed(() =>
  planSheet.value
    ? resolvePlan({ goal: { ...profileGoal.value, source: 'today' }, legacy: legacyPlan(), currency: displayCurrency.value, sheet: planSheet.value, from: planSheet.value.from })
    : null,
)
const simStart = computed(() => (plan.value ? monteCarloStart({ plan: plan.value, positions: planSheet.value.positions, from: planSheet.value.from }) : null))
const simSettings = computed(() => (simStart.value ? loadMonteCarloSettings(simStart.value, displayCurrency.value) : null))
const profileHasGoal = computed(() => Boolean(profileGoal.value?.amount && profileGoal.value?.date))
const simulation = ref(null)
let worker = null
let lastId = 0
watch(
  () => (simStart.value && simSettings.value ? monteCarloParams(simStart.value, simSettings.value, plan.value) : null),
  (params) => {
    if (!params?.goal) {
      simulation.value = null
      return
    }
    const id = ++lastId
    try {
      worker ??= new Worker(new URL('../lib/simulation.worker.js', import.meta.url), { type: 'module' })
      worker.onmessage = (event) => {
        if (event.data.id === lastId && !event.data.error) simulation.value = event.data.result
      }
      worker.postMessage({ id, params: JSON.parse(JSON.stringify(params)) })
    } catch {
      simulation.value = null
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => worker?.terminate())

const goalFigures = computed(() => {
  const p = plan.value
  const result = simulation.value
  if (!p?.date || !result || result.goalChance === null) return []
  const last = result.years[result.years.length - 1]
  const median = last.real[2] // en monnaie d'aujourd'hui, comme le montant visé
  const date = formatMonthYear(p.date)
  return [
    {
      key: 'chance',
      label: t('annualReview.goal.chance'),
      value: percent(result.goalChance),
      negative: result.goalChance < 0.4,
      hint: t('annualReview.goal.chanceHint', { amount: formatAmount(p.amount), date }),
    },
    { key: 'goal', label: t('annualReview.goal.goal'), value: formatAmount(p.amount), hint: date },
    { key: 'median', label: t('annualReview.goal.median', { date }), value: formatAmount(median), hint: t('annualReview.goal.medianHint') },
    { key: 'monthly', label: t('annualReview.goal.monthly'), value: formatAmount(p.monthly), hint: t('annualReview.goal.monthlyHint') },
  ]
})

// 9. Tes décisions pour l'année suivante : la note de l'année du bilan, enregistrée 800 ms après la frappe
const draft = ref('')
const noteState = ref('')
let noteTimer = null
watch(
  () => [review.value?.year, annualNotes.value[review.value?.year ?? ''] ?? ''],
  ([noteYear, saved], previous) => {
    // Nouvelle année, ou note reçue du profil : le champ la reprend (sans écraser une frappe en cours de la même année)
    if (!previous || previous[0] !== noteYear || draft.value === previous[1]) draft.value = saved
  },
  { immediate: true },
)
async function saveNow() {
  clearTimeout(noteTimer)
  const year = review.value?.year
  if (!year || draft.value === (annualNotes.value[year] ?? '')) return
  noteState.value = t('annualReview.notes.saving')
  noteState.value = (await saveNote(year, draft.value)) ? t('annualReview.notes.saved') : ''
}
function scheduleSave() {
  noteState.value = ''
  clearTimeout(noteTimer)
  noteTimer = setTimeout(saveNow, 800)
}
onBeforeUnmount(() => {
  clearTimeout(noteTimer)
  saveNow()
})

// PDF de cette page seule : « Overfolio bilan 2025 » (nom traduit), photographiée telle qu'elle s'affiche
async function downloadPdf() {
  await saveNow() // la note en cours de frappe est enregistrée et figure dans le PDF
  await exportPage(router, t('annualReview.pdf.file', { year: year.value }))
}
</script>
