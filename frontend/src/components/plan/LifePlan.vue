<!--
  Your plan, en haut : trois chiffres (capital au début de la retraite, jusqu'à quand dure ton argent, dépense tenable),
  le patrimoine année par année avec ses repères ①②③ (lib/charts/lifeWealth.js) et, dessous, d'où vient l'argent
  (lib/charts/targetGrowth.js). La projection : composables/usePlanFlows.js puis lib/target.js ; les marchés mauvais :
  Monte Carlo dans un Web Worker (lib/lifePlan.js). `disabled` : pendant un essai, les repères ne bougent pas.
  Masquables pour tous par le propriétaire (Visibility).
-->
<template>
  <div v-if="current.origin.start !== 'default'" class="mt-6" data-testid="life-plan">
    <div class="grid gap-3 md:grid-cols-3" aria-live="polite">
      <div class="rounded-xl border border-line bg-paper p-4 shadow-soft" data-testid="life-capital">
        <p class="text-sm text-ink-2">{{ t(retired.year ? 'lifePlan.tiles.capital' : 'lifePlan.tiles.capitalWithdrawals', { year: startYear }) }}</p>
        <p class="mt-1 text-2xl font-bold tabular-nums text-ink">{{ formatAmount(capital) }}</p>
        <p class="mt-1 text-xs text-ink-3">{{ t(`lifePlan.unit.${planUnit}`) }}</p>
      </div>
      <div class="rounded-xl border border-line bg-paper p-4 shadow-soft" data-testid="life-lasts">
        <p class="text-sm text-ink-2">{{ t('lifePlan.tiles.lasts') }}</p>
        <template v-if="need > 0">
          <p class="mt-1 text-2xl font-bold tabular-nums" :class="exhausted ? 'text-danger' : 'text-success'">{{ lastsText }}</p>
          <p class="mt-1 text-xs text-ink-3">{{ lastsHint }}</p>
        </template>
        <p v-else class="mt-1 text-sm text-ink-2">{{ t('lifePlan.tiles.noSpending') }}</p>
      </div>
      <div class="rounded-xl border border-line bg-paper p-4 shadow-soft" data-testid="life-sustainable">
        <p class="text-sm text-ink-2">{{ t(birthYear ? 'lifePlan.tiles.sustainable' : 'lifePlan.tiles.sustainableYear', { age: dates.lastAge, year: dates.lastYear }) }}</p>
        <p class="mt-1 text-2xl font-bold tabular-nums text-ink">{{ sustainable === null ? '–' : t('lifePlan.tiles.perYear', { amount: formatAmount(sustainable) }) }}</p>
        <p v-if="need > 0 && sustainable !== null" class="mt-1 text-xs text-ink-3">
          {{ t('lifePlan.tiles.instead', { amount: formatAmount(need) }) }}
          <button
            v-if="!disabled"
            type="button"
            class="ml-1 font-semibold text-accent underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            data-testid="life-apply"
            @click="apply"
          >
            {{ t('lifePlan.tiles.apply') }}
          </button>
        </p>
      </div>
    </div>

    <section v-if="isChartVisible('plan-life-wealth')" class="mt-4 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-vie">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titre-vie" class="text-h3 text-ink">{{ t('lifePlan.title') }}</h2>
        <SegmentedControl :model-value="planUnit" :options="unitOptions" :label="t('planBar.unit')" compact data-pdf-ignore @update:model-value="setPlanUnit" />
      </div>
      <p class="mt-1 text-sm text-ink-3">{{ t('lifePlan.lead') }}</p>
      <PlanMarkers class="mt-3" :markers="markers" :years="years" :disabled="disabled" @move="move" />
      <BaseChart :option="wealthChart" :height="560" :label="summary" />
      <p v-if="badYear" class="mt-2 text-xs text-ink-3" data-testid="life-bad">{{ t('lifePlan.badExhausted', { year: badYear }) }}</p>
    </section>

    <section v-if="isChartVisible('models-target-growth')" class="mt-4 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-origine">
      <h2 id="titre-origine" class="text-h3 text-ink">{{ t('lifePlan.growthTitle') }}</h2>
      <BaseChart class="mt-3" :option="growthChart" :height="380" :label="t('lifePlan.growthTitle')" />
    </section>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import PlanMarkers from './PlanMarkers.vue'
import BaseChart from '../charts/BaseChart.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import { usePlanFlows } from '../../composables/usePlanFlows.js'
import { useSimulationWorker } from '../../composables/useMonteCarlo.js'
import { usePlan } from '../../composables/usePlan.js'
import { useTheme } from '../../composables/useTheme.js'
import { lifeWealthOption } from '../../lib/charts/lifeWealth.js'
import { targetGrowthOption } from '../../lib/charts/targetGrowth.js'
import { displayCurrency } from '../../lib/displayCurrency.js'
import { estateSettings, updateEstate } from '../../lib/estateSettings.js'
import { fireSettings, updateFire } from '../../lib/fireSettings.js'
import { formatAmount } from '../../lib/format.js'
import { isChartVisible } from '../../lib/hiddenCharts.js'
import { badMarketLine, badMarketParams, exhaustion, lifePhases, sustainableSpending } from '../../lib/lifePlan.js'
import { updateTarget } from '../../lib/modelTarget.js'
import { savedSimulation } from '../../lib/monteCarloSettings.js'
import { chartInk } from '../../lib/palette.js'
import { PLAN_UNITS, planUnit, setPlanUnit } from '../../lib/plan.js'
import { projectTotals } from '../../lib/target.js'

defineProps({ disabled: { type: Boolean, default: false } })

const { t } = useI18n()
const theme = useTheme()
const { current, sheet } = usePlan()
const { thisYear, flows, dates, retired, need } = usePlanFlows()

const unitOptions = computed(() => PLAN_UNITS.map((value) => ({ value, label: t(`planBar.units.${value}`) })))
const birthYear = computed(() => fireSettings.value.birthYear ?? null)
const today = computed(() => current.value.start ?? 0)
const span = computed(() => ({ fromYear: thisYear, toYear: dates.value.lastYear, start: sheet.value.from, end: `${dates.value.lastYear}-12-31` }))

const run = (extra = {}) => projectTotals({ today: today.value, ...flows.value, ...extra, ...span.value })
const path = computed(() => run())
const years = computed(() => path.value.map((point) => point.year))
const exhausted = computed(() => exhaustion(path.value))
const sustainable = computed(() => sustainableSpending((amount) => run({ withdrawal: amount })))

/* ---------- Chiffres ---------- */

const startYear = computed(() => retired.value.year ?? dates.value.withdrawalStart)
// Au début de l'année du départ : la fin de la précédente
const capital = computed(() => (path.value.filter((point) => point.year < startYear.value).pop() ?? path.value[0]).total)

const lastsText = computed(() => {
  if (!exhausted.value) {
    return birthYear.value ? t('lifePlan.tiles.beyondAge', { age: dates.value.lastAge }) : t('lifePlan.tiles.beyondYear', { year: dates.value.lastYear })
  }
  return birthYear.value ? t('lifePlan.tiles.until', { year: exhausted.value, age: exhausted.value - birthYear.value }) : String(exhausted.value)
})
const lastsHint = computed(() => {
  if (!birthYear.value) return t('lifePlan.tiles.noBirthYear')
  const missing = exhausted.value ? dates.value.lastAge - (exhausted.value - birthYear.value) : 0
  return missing > 0
    ? t('lifePlan.tiles.missing', { age: dates.value.lastAge, years: missing }, missing)
    : t('lifePlan.tiles.reached', { age: dates.value.lastAge })
})

/** La dépense tenable devient la tienne ; l'ancienne valeur d'Estate ne doit pas revenir. */
function apply() {
  if (estateSettings.value.lifestyle) updateEstate({ lifestyle: null })
  updateFire({ expenses: sustainable.value })
}

/* ---------- Repères ---------- */

const markers = computed(() => {
  const { monthlyEnd, withdrawalStart, lastYear } = dates.value
  const list = [
    { key: 'monthlyEnd', n: 1, label: t('lifePlan.markers.monthlyEnd'), year: monthlyEnd, min: thisYear, max: lastYear },
    { key: 'withdrawalStart', n: 2, label: t('lifePlan.markers.withdrawalStart'), year: withdrawalStart, min: thisYear + 1, max: lastYear },
  ]
  const { year } = retired.value
  if (year !== null) {
    list.push({ key: 'retirement', n: 3, label: t('lifePlan.markers.retirement'), year, min: Math.max(thisYear, birthYear.value + 40), max: Math.min(lastYear, birthYear.value + 80) })
  }
  return list
})
// Ceux de l'axe seulement : un repère hors du graphique n'y a pas de trait
const lines = computed(() => markers.value.filter((marker) => years.value.includes(marker.year)))

function move(key, year) {
  if (key === 'retirement') updateFire({ pensionAge: year - birthYear.value })
  else updateTarget({ [key]: year })
}

/* ---------- Marchés mauvais (Monte Carlo) ---------- */

const bad = useSimulationWorker('fan', () => ({
  params: badMarketParams({
    mix: sheet.value.mix,
    start: today.value,
    // En monnaie courante : la simulation donne les deux unités
    flows: { ...flows.value, indexation: current.value.inflation },
    span: span.value,
    inflation: current.value.inflation,
    risks: savedSimulation(displayCurrency.value).assets,
  }),
}))
const badLine = computed(() => {
  const line = badMarketLine(bad.result.value, { start: today.value, unit: planUnit.value })
  return line?.length === path.value.length ? line : null
})
const badYear = computed(() => {
  const i = badLine.value?.findIndex((value) => value < 1) ?? -1
  return need.value > 0 && i > 0 ? years.value[i] : null
})

/* ---------- Graphiques ---------- */

const ink = computed(() => chartInk(theme.isDark.value ? 'dark' : 'light'))
const wealthChart = computed(() =>
  lifeWealthOption(
    {
      path: path.value,
      bad: badLine.value,
      phases: lifePhases({ thisYear, ...dates.value, retirementYear: retired.value.year }),
      markers: lines.value,
      birthYear: birthYear.value,
      exhausted: need.value > 0 ? exhausted.value : null,
    },
    ink.value,
  ),
)
const growthChart = computed(() => targetGrowthOption(path.value, today.value, ink.value, { markers: lines.value }))
const summary = computed(() =>
  t('lifePlan.summary', { capital: formatAmount(capital.value), year: startYear.value, lasts: need.value > 0 ? lastsText.value : '–' }),
)
</script>
