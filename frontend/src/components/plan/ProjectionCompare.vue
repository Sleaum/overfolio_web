<!--
  Projection (views/PlanLayout.vue) : les six méthodes sur une ligne chacune (chance d'atteindre l'objectif, mauvais cas,
  médiane, bon cas, date atteinte). Les pages de méthode ne répètent pas ces chiffres : elles donnent le détail.
  Mêmes réglages que chaque page (« Ton plan », préférences des méthodes), calculés dans un Web Worker
  (lib/projectionCompare.js) ; Compound : un seul rendement, sans hasard. Montants avec formatAmount (masqués par Privacy).
-->
<template>
  <section class="rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-methodes" data-testid="projection-compare">
    <header class="border-b border-line px-4 py-3 sm:px-6">
      <h2 id="titre-methodes" class="text-h3 text-ink">{{ t('planBar.compare.title') }}</h2>
      <p class="mt-1 text-sm text-ink-3">
        {{ goalText }}
        {{ t(`planBar.units.${planUnit}`) }}.
        <span v-if="computing" role="status">{{ t('simulationPage.computing') }}</span>
      </p>
    </header>
    <div class="overflow-x-auto px-4 py-2 sm:px-6">
      <table class="w-full min-w-[36rem] text-sm">
        <thead class="border-b border-line text-ink-2">
          <tr>
            <th scope="col" class="py-2 pr-4 text-left font-medium">{{ t('planPages.methods') }}</th>
            <th v-for="column in COLUMNS" :key="column" scope="col" class="py-2 pl-4 text-right font-medium">{{ t(`planBar.compare.${column}`) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key" class="border-b border-line last:border-0" :class="row.current ? 'bg-accent-wash' : ''" :data-testid="`compare-${row.key}`">
            <th scope="row" class="py-2 pr-4 text-left">
              <router-link :to="row.to" class="font-semibold text-accent underline-offset-4 hover:underline" :aria-current="row.current ? 'page' : undefined">{{ row.title }}</router-link>
            </th>
            <td v-for="column in COLUMNS" :key="column" class="py-2 pl-4 text-right tabular-nums" :class="column === 'median' ? 'font-semibold text-ink' : 'text-ink-2'">{{ row[column] }}</td>
          </tr>
        </tbody>
      </table>
      <p class="py-2 text-xs text-ink-3">{{ t('planBar.compare.note') }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useCompound } from '../../composables/useCompound.js'
import { useSimulationWorker } from '../../composables/useMonteCarlo.js'
import { usePlan } from '../../composables/usePlan.js'
import { useProjection } from '../../composables/useProjection.js'
import { useTestedPortfolio } from '../../composables/useTestedPortfolio.js'
import { displayCurrency } from '../../lib/displayCurrency.js'
import { formatAmount, formatMonthYear, percent } from '../../lib/format.js'
import { loadMonteCarloSettings, monteCarloParams, monteCarloStart } from '../../lib/monteCarloSettings.js'
import { planUnit } from '../../lib/plan.js'
import { PLAN_PAGES } from '../../lib/planMenu.js'
import { readPreference, writeListeners } from '../../lib/preferences.js'
import { addMonths } from '../../lib/projection.js'
import { projectTotals } from '../../lib/target.js'

const { t } = useI18n()
const route = useRoute()
const { ready, sheet, current } = usePlan()
const { state: tested } = useTestedPortfolio()
const projection = useProjection()
const compound = useCompound()

const COLUMNS = ['chance', 'bad', 'median', 'good', 'reach']
const METHODS = PLAN_PAGES.find((page) => page.key === 'projection').methods

/** Préférence JSON d'une méthode, {} si absente ou illisible. */
function saved(key) {
  try {
    return JSON.parse(readPreference(key) ?? 'null') ?? {}
  } catch {
    return {}
  }
}

// Relu quand une page de méthode garde un réglage
const writes = ref(0)
const onWrite = () => (writes.value += 1)
writeListeners.add(onWrite)
onBeforeUnmount(() => writeListeners.delete(onWrite))

const input = computed(() => {
  if (!ready.value) return null
  writes.value
  const testable = tested.value.status === 'ready' ? tested.value.testable : null
  const start = monteCarloStart({ plan: current.value, positions: sheet.value.positions, tested: testable, from: sheet.value.from })
  return {
    monteCarlo: start ? monteCarloParams(start, loadMonteCarloSettings(start, displayCurrency.value), current.value) : null,
    tested: testable,
    options: projection.options.value,
    block: saved('bootstrap').block,
    returns: saved('scenarios').returns,
  }
})
const { result, computing } = useSimulationWorker('compare', () => ({ params: input.value }), { first: 50 })

const compoundRow = computed(() => {
  if (!ready.value) return null
  const path = projectTotals({ today: current.value.start ?? 0, ...compound.flows.value, ...compound.span.value })
  return { median: formatAmount(path[path.length - 1].total) }
})

const rows = computed(() =>
  METHODS.map((method) => {
    const row = { key: method.key, title: method.title, to: method.to, current: route.path === method.to, chance: '–', bad: '–', median: '–', good: '–', reach: '–' }
    if (method.key === 'compound') return { ...row, ...compoundRow.value }
    const run = result.value?.[method.key]
    if (!run) return row
    const month = run.month ?? projection.months.value
    const amount = (value) => formatAmount(projection.show(value, month))
    return {
      ...row,
      chance: run.chance === null ? '–' : percent(run.chance),
      bad: amount(run.bad),
      median: amount(run.median),
      good: amount(run.good),
      reach: run.reach === null ? '–' : formatMonthYear(addMonths(projection.startDate.value, run.reach)),
    }
  }),
)

const goalText = computed(() => {
  const goal = projection.goal.value
  return goal ? t('planBar.compare.goal', { amount: formatAmount(goal.amount), date: formatMonthYear(goal.iso) }) : t('planBar.compare.noGoal')
})
</script>
