<!--
  Page « Monte Carlo » de la rubrique Simulation (/simulation, menu à gauche : SimulationLayout.vue) : simulation de
  Monte-Carlo de ton patrimoine financier net, avec la probabilité d'atteindre ton objectif, puis « Après ton objectif :
  vivre de ton capital » (components/plan/WithdrawalPhase.vue). Montant visé, date, versement, inflation, départ et
  portefeuille testé : ton plan (bandeau du haut, composables/usePlan.js). Ici, les réglages avancés, repliés : frais, prêt,
  hypothèses par type d'actif, retenus par le navigateur (composables/useMonteCarlo.js). Calculs dans lib/simulation.js,
  exécutés dans un Web Worker (lib/simulation.worker.js). Montants dans la devise d'affichage, en monnaie d'aujourd'hui
  ou courante selon le bandeau (lib/plan.js, planUnit).
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.monteCarlo') }}</h1>
      <p class="mt-3 text-lead text-ink-2">
        {{ t('simulationPage.lead', { runs: runsLabel }) }}
      </p>
      <ConversionNote :table="portfolio.data.value" class="mt-2" />
    </header>

    <PortfolioUnavailable v-if="state.status !== 'ready'" class="mt-10" :state="state" @fallback="fallback" />

    <template v-else>
      <!-- Repères -->
      <section aria-labelledby="titre-resultats" class="mt-10">
        <h2 id="titre-resultats" class="sr-only">{{ t('simulationPage.results') }}</h2>
        <dl class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-live="polite">
          <div v-for="kpi in kpis" :key="kpi.label" class="rounded-xl border border-line bg-paper p-5 shadow-soft">
            <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
            <dd class="mt-1 text-2xl font-bold tabular-nums" :class="kpi.tone || 'text-ink'">{{ kpi.value }}</dd>
            <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
          </div>
        </dl>
      </section>

      <!-- Éventail -->
      <!-- Carte masquable pour tous par le propriétaire (rubrique Visibility, lib/hiddenCharts.js) -->
      <section v-if="isChartVisible('simulation-monteCarlo-fan')" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-eventail">
        <ChartHeader
          v-model:view="view"
          title-id="titre-eventail"
          :title="t('simulationPage.fanTitle')"
        >
          <template #note>
            {{ planUnit === 'real' ? t('simulationPage.realNote', { currency: currencyLabel() }) : t('simulationPage.nominalNote', { currency: currencyLabel() }) }}
              <span v-if="computing" class="ml-1 text-ink-3">{{ t('simulationPage.computing') }}</span>
          </template>
        </ChartHeader>
        <div class="p-4 sm:p-6">
          <div v-if="!result" role="status" class="flex h-80 items-center justify-center rounded-lg bg-wash text-ink-2 motion-safe:animate-pulse">
            {{ t('simulationPage.computingRuns', { runs: runsLabel }) }}
          </div>
          <template v-else>
            <DataTableView
              v-if="view === 'table'"
              :columns="table.columns"
              :rows="table.rows"
              :numeric="table.numeric"
              :caption="t('simulationPage.tableCaption')"
            />
            <BaseChart v-else :option="option" :height="420" :min-width="560" :label="summary" />
            <p class="mt-4 text-sm text-ink-2">
              {{ t('simulationPage.fanHelp') }}
            </p>
          </template>
        </div>
      </section>

      <WithdrawalPhase v-if="plan.date" class="mt-8" :plan="plan" :settings="settings" :params="params" />

      <!-- Réglages avancés, repliés : le plan suffit pour commencer -->
      <details class="group mt-8 rounded-xl border border-line bg-paper shadow-soft" data-testid="mc-advanced">
        <summary class="flex cursor-pointer items-center justify-between gap-4 px-4 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-6">
          <span>
            <span class="block text-h3 text-ink">{{ t('simulationPage.advanced') }}</span>
            <span class="mt-1 block text-ink-2">{{ t('simulationPage.startPoint', { date: startLabel }) }}</span>
          </span>
          <span class="shrink-0 text-sm font-semibold text-accent group-open:hidden">{{ t('simulationPage.show') }}</span>
          <span class="hidden shrink-0 text-sm font-semibold text-accent group-open:inline">{{ t('simulationPage.hide') }}</span>
        </summary>

        <div class="grid gap-x-6 gap-y-5 border-t border-line p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
          <NumberField id="sim-hausse" v-model="settings.extraGrowth" :label="t('simulationPage.contributionGrowth')" :suffix="t('simulationPage.perYear')" :step="0.5" :hint="t('simulationPage.contributionGrowthHint')" />
          <NumberField id="sim-pret" v-model="settings.debtPayment" :label="t('simulationPage.debtPayment')" :suffix="t('simulationPage.perMonth', { currency: currencySymbol() })" :step="50" :hint="debtHint" />
          <NumberField id="sim-frais" v-model="settings.fees" :label="t('simulationPage.fees')" suffix="%" :step="0.05" :hint="t('simulationPage.feesHint')" />
          <div class="flex items-start gap-3 sm:col-span-2">
            <input id="sim-queues" v-model="settings.fatTails" type="checkbox" class="mt-1 h-4 w-4 accent-accent" />
            <label for="sim-queues" class="text-ink">
              {{ t('simulationPage.fatTails') }}
              <span class="block text-sm text-ink-3">
                {{ t('simulationPage.fatTailsHint') }}
              </span>
            </label>
          </div>
          <div class="sm:text-right"><AppButton variant="secondary" size="sm" @click="reset">{{ t('simulationPage.reset') }}</AppButton></div>
        </div>

        <div class="border-t border-line p-4 sm:p-6">
          <h3 class="font-semibold text-ink">{{ t('simulationPage.byType') }}</h3>
          <p class="mt-1 max-w-3xl text-sm text-ink-2">
            {{ fromHistory ? t('simulationPage.byClassHelp') : t('simulationPage.byTypeHelp') }}
          </p>
          <div class="mt-4 overflow-x-auto">
            <table class="w-full min-w-[640px] text-left text-sm">
              <thead class="border-b border-line text-ink-2">
                <tr>
                  <th scope="col" class="py-2 pr-4 font-medium">{{ t('simulationPage.cols.type') }}</th>
                  <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('simulationPage.cols.amount') }}</th>
                  <th scope="col" class="py-2 pr-4 font-medium">{{ t('simulationPage.cols.return') }}</th>
                  <th scope="col" class="py-2 pr-4 font-medium">{{ t('simulationPage.cols.volatility') }}</th>
                  <th scope="col" class="py-2 pr-4 font-medium">{{ t('simulationPage.cols.link') }}</th>
                  <th scope="col" class="py-2 font-medium">{{ t('simulationPage.cols.invest') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="asset in assetRows" :key="asset.name" class="border-b border-line last:border-0">
                  <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ asset.label }}</th>
                  <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ formatAmount(asset.amount) }}</td>
                  <td class="py-2 pr-4">
                    <input v-model.number="settings.assets[asset.name].mu" type="number" step="0.5" :aria-label="t('simulationPage.a11y.return', { asset: asset.label })" :class="cellInput" />
                  </td>
                  <td class="py-2 pr-4">
                    <input v-model.number="settings.assets[asset.name].sigma" type="number" step="1" min="0" :aria-label="t('simulationPage.a11y.volatility', { asset: asset.label })" :class="cellInput" />
                  </td>
                  <td class="py-2 pr-4">
                    <input v-model.number="settings.assets[asset.name].rho" type="number" step="0.05" min="-1" max="1" :aria-label="t('simulationPage.a11y.link', { asset: asset.label })" :class="cellInput" />
                  </td>
                  <td class="py-2">
                    <input v-model="settings.assets[asset.name].invest" type="checkbox" class="h-4 w-4 accent-accent" :aria-label="t('simulationPage.a11y.invest', { asset: asset.label })" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </details>

      <section class="mt-8 max-w-3xl text-ink-2" aria-labelledby="titre-limites">
        <h2 id="titre-limites" class="text-h3 text-ink">{{ t('simulationPage.limitsTitle') }}</h2>
        <ul class="mt-3 list-disc space-y-1 pl-5">
          <li v-for="limit in tList('simulationPage.limits')" :key="limit">{{ limit }}</li>
        </ul>
        <p class="mt-4 text-sm">{{ t('simulationPage.notAdvice') }}</p>
      </section>
    </template>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { tList } from '../i18n/index.js'
import { computed, ref } from 'vue'
import AppButton from '../components/ui/AppButton.vue'
import NumberField from '../components/ui/NumberField.vue'
import BaseChart from '../components/charts/BaseChart.vue'
import ChartHeader from '../components/charts/ChartHeader.vue'
import DataTableView from '../components/charts/DataTableView.vue'
import ConversionNote from '../components/ConversionNote.vue'
import WithdrawalPhase from '../components/plan/WithdrawalPhase.vue'
import PortfolioUnavailable from '../components/simulation/PortfolioUnavailable.vue'
import { useMonteCarlo, useSimulationWorker } from '../composables/useMonteCarlo.js'
import { usePlan } from '../composables/usePlan.js'
import { fanOption } from '../lib/charts/simulationFan.js'
import { capitalize, currencyLabel, currencySymbol, formatAmount, formatDateLong, formatMonthYear, formatNumber, percent } from '../lib/format.js'
import { isChartVisible } from '../lib/hiddenCharts.js'
import { CLASS_PREFIX, RUNS } from '../lib/monteCarloSettings.js'
import { planUnit, priceLevel } from '../lib/plan.js'

const { t } = useI18n()

const cellInput =
  'w-24 rounded-md border border-line-strong bg-paper px-2 py-1 text-right tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const runsLabel = formatNumber(RUNS)
const view = ref('chart')

/* ---------- Plan et réglages avancés ---------- */

const { current: plan, portfolio } = usePlan()
const { state, start, settings, params, reset, fallback } = useMonteCarlo()
const startLabel = computed(() => (start.value?.date ? formatDateLong(start.value.date) : ''))

// Ta cible ou un modèle : des classes d'actifs, aux hypothèses tirées de leur histoire
const fromHistory = computed(() => plan.value.source !== 'today')
const assetLabel = (name) => (name.startsWith(CLASS_PREFIX) ? t(`modelsPage.classes.${name.slice(CLASS_PREFIX.length)}`) : capitalize(name))
const assetRows = computed(() =>
  (start.value?.assets ?? []).filter((asset) => settings.assets[asset.name]).map((asset) => ({ ...asset, label: assetLabel(asset.name) })),
)

/* ---------- Calcul ---------- */

const { result, computing } = useSimulationWorker('fan', () => ({ params: params.value }))

/* ---------- Affichage ---------- */

const points = computed(() => {
  if (!result.value || !start.value) return []
  const [y, m] = start.value.date.split('-').map(Number)
  const today = start.value.assets.reduce((sum, asset) => sum + asset.amount, 0) - start.value.debt
  return [
    // Point de départ : le patrimoine d'aujourd'hui, identique dans toutes les trajectoires
    { label: formatMonthYear(Date.UTC(y, m - 1, 1)), month: 0, values: [today, today, today, today, today] },
    ...result.value.years.map((year) => ({
      label: formatMonthYear(Date.UTC(y, m - 1 + year.month, 1)),
      month: year.month,
      values: year[planUnit.value],
    })),
  ]
})
const last = computed(() => points.value[points.value.length - 1])

// Montant visé, dans l'unité affichée
const goalAmount = computed(() => plan.value.amount * (planUnit.value === 'real' ? 1 : priceLevel(plan.value.inflation, plan.value.months)))
const goalPoint = computed(() => {
  const months = plan.value.months
  if (!points.value.length || !(goalAmount.value > 0) || months <= 0) return null
  const nearest = points.value.reduce((best, point) => (Math.abs(point.month - months) < Math.abs(best.month - months) ? point : best))
  return { label: nearest.label, amount: goalAmount.value }
})

const option = computed(() => fanOption(points.value, goalPoint.value))

const kpis = computed(() => {
  if (!result.value || !last.value) return []
  const [p10, , p50, , p90] = last.value.values
  const chance = result.value.goalChance
  const unitText = t(planUnit.value === 'real' ? 'simulationPage.realUnitText' : 'simulationPage.nominalUnitText', { currency: currencyLabel() })
  return [
    {
      label: t('simulationPage.kpi.chance'),
      value: chance === null ? '–' : percent(chance),
      hint: chance === null ? t('simulationPage.kpi.chooseGoal') : t('simulationPage.kpi.goalAt', { amount: formatAmount(goalAmount.value), date: formatMonthYear(plan.value.date) }),
      tone: chance === null ? '' : chance >= 0.75 ? 'text-success' : chance < 0.4 ? 'text-danger' : 'text-ink',
    },
    {
      label: t('simulationPage.kpi.medianIn', { date: last.value.label }),
      value: formatAmount(p50),
      hint: t('simulationPage.kpi.medianHint', { unit: unitText }),
    },
    { label: t('simulationPage.kpi.poor'), value: formatAmount(p10), hint: t('simulationPage.kpi.poorHint') },
    { label: t('simulationPage.kpi.good'), value: formatAmount(p90), hint: t('simulationPage.kpi.goodHint') },
  ]
})

const summary = computed(() => {
  if (!last.value) return t('simulationPage.summaryDefault')
  const [p10, , p50, , p90] = last.value.values
  const chance = result.value?.goalChance
  return (
    t('simulationPage.summary', { runs: runsLabel, date: last.value.label, median: formatAmount(p50), p10: formatAmount(p10), p90: formatAmount(p90) }) +
    (chance === null || chance === undefined
      ? ''
      : ` ${t('simulationPage.summaryChance', { amount: formatAmount(goalAmount.value), chance: percent(chance) })}`)
  )
})

const table = computed(() => ({
  columns: [
    t('chart.date'),
    t('simulationPage.table.poor'),
    t('simulationPage.table.p25'),
    t('simulation.median'),
    t('simulationPage.table.p75'),
    t('simulationPage.table.good'),
  ],
  numeric: [false, true, true, true, true, true],
  rows: points.value.map((point) => [point.label, ...point.values.map((value) => formatAmount(value))]),
}))

const debtHint = computed(() =>
  start.value?.debt > 0 ? t('simulationPage.hint.debt', { amount: formatAmount(start.value.debt) }) : t('simulationPage.hint.noDebt'),
)
</script>
