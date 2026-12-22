<!--
  Projection, méthode « Compound » (/plan/projection/compound, rubrique Plan : PlanLayout.vue) : ton plan à rendement
  constant, le montant à sa date (aujourd'hui + versements + intérêts composés), son détail, l'écart avec ton objectif et
  le graphique année / montant ; en réglages avancés, la fin des versements et des retraits d'ici là, gardés avec ta cible
  (lib/modelTarget.js). Versement, rendement, inflation, date et départ : ton plan (composables/useCompound.js). Calculs :
  projectTotals de lib/target.js, comme le plan d'actions d'Allocation, qui part de cette projection.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h2 class="text-2xl font-bold tracking-tight text-ink">{{ t('planPages.compound.title') }}</h2>
      <p class="mt-2 text-ink-2">{{ t('planPages.compound.lead', { rate: formatDecimal(plan.rate) }) }}</p>
    </header>

    <div v-if="!ready" role="status" class="mt-8 h-64 rounded-xl bg-wash motion-safe:animate-pulse">
      <span class="sr-only">{{ t('testedPortfolio.loading') }}</span>
    </div>
    <!-- Sans feuille lisible ni départ réglé dans le plan : rien à projeter -->
    <section v-else-if="plan.origin.start === 'default'" class="mt-8 max-w-3xl rounded-xl border border-line bg-paper p-5 shadow-soft sm:p-6">
      <p class="text-ink-2">{{ t('targetPage.compare.noData') }}</p>
      <AppButton class="mt-3" :to="{ path: '/googlesheet', query: { onglet: 'portfolio' } }" variant="secondary" size="sm">{{ t('chartUi.openSheet') }}</AppButton>
    </section>

    <template v-else>
    <div class="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
    <section class="rounded-xl border border-line bg-paper p-5 shadow-soft" aria-labelledby="titre-projete" aria-live="polite">
      <h3 id="titre-projete" class="text-sm text-ink-2">{{ t('targetPage.settings.finalAmount', { year }) }}</h3>
      <p class="mt-1 text-3xl font-bold tabular-nums text-ink" data-testid="target-final-amount">{{ formatAmount(last.total) }}</p>
      <p v-if="goalText" class="mt-1 text-sm" :class="reached ? 'text-success' : 'text-ink-2'" data-testid="compound-goal">{{ goalText }}</p>
      <dl class="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
        <div class="flex justify-between gap-4">
          <dt class="text-ink-2">{{ t('targetPage.settings.breakdown.today') }}</dt>
          <dd class="tabular-nums text-ink">{{ formatAmount(today) }}</dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink-2">{{ t('targetPage.settings.breakdown.contributions') }}</dt>
          <dd class="tabular-nums text-ink">+ {{ formatAmount(last.contributions) }}</dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-ink-2">{{ t('targetPage.settings.breakdown.interest') }}</dt>
          <dd class="tabular-nums text-ink">{{ last.interest < 0 ? '−' : '+' }} {{ formatAmount(Math.abs(last.interest)) }}</dd>
        </div>
        <div v-if="last.withdrawals > 0" class="flex justify-between gap-4">
          <dt class="text-ink-2">{{ t('targetPage.settings.breakdown.withdrawals') }}</dt>
          <dd class="tabular-nums text-danger">− {{ formatAmount(last.withdrawals) }}</dd>
        </div>
      </dl>
      <p class="mt-4 text-xs text-ink-3">{{ t(`targetPage.settings.unit.${planUnit}`, { rate: formatDecimal(plan.rate), inflation: formatDecimal(plan.inflation) }) }}</p>
    </section>

    <!-- Masquable pour tous par le propriétaire (rubrique Visibility, lib/hiddenCharts.js) -->
    <section v-if="isChartVisible('models-target-growth')" class="rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-annees">
      <h3 id="titre-annees" class="text-h3 text-ink">{{ t('targetPage.growth.title', { year }) }}</h3>
      <BaseChart class="mt-3" :option="chart" :height="320" :label="summary" />
    </section>
    </div>

    <details class="group mt-6 rounded-xl border border-line bg-paper shadow-soft" data-testid="compound-advanced">
      <summary class="flex cursor-pointer items-center justify-between gap-4 px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <span class="font-semibold text-ink">{{ t('targetPage.settings.advanced') }}</span>
        <span class="text-sm font-semibold text-accent group-open:hidden">{{ t('simulationPage.show') }}</span>
        <span class="hidden text-sm font-semibold text-accent group-open:inline">{{ t('simulationPage.hide') }}</span>
      </summary>
      <div class="grid gap-x-6 gap-y-5 border-t border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div v-for="field in fields" :key="field.key">
          <label :for="`cible-${field.key}`" class="block text-sm text-ink-2">{{ field.label }}</label>
          <input
            :id="`cible-${field.key}`"
            type="number"
            :min="field.min"
            :max="field.max"
            :step="field.step"
            :value="target[field.key] ?? ''"
            :placeholder="field.placeholder"
            class="mt-1 w-full rounded-lg border border-line-strong bg-paper px-3 py-2 tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-describedby="cible-flux-aide"
            @change="change(field, $event.target.value)"
          />
        </div>
      </div>
      <p id="cible-flux-aide" class="px-4 pb-4 text-xs text-ink-3">{{ endHint }} {{ withdrawalHint }}</p>
    </details>
    <p class="mt-6 text-sm text-ink-3">{{ t('simulationPage.notAdvice') }}</p>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
import BaseChart from '../components/charts/BaseChart.vue'
import { useCompound } from '../composables/useCompound.js'
import { usePlan } from '../composables/usePlan.js'
import { useTheme } from '../composables/useTheme.js'
import { targetGrowthOption } from '../lib/charts/targetGrowth.js'
import { currencyLabel, formatAmount, formatDecimal } from '../lib/format.js'
import { isChartVisible } from '../lib/hiddenCharts.js'
import { modelTarget, updateTarget } from '../lib/modelTarget.js'
import { chartInk } from '../lib/palette.js'
import { planUnit, priceLevel } from '../lib/plan.js'
import { projectTotals } from '../lib/target.js'

const { t } = useI18n()
const theme = useTheme()
const { ready, current: plan } = usePlan()
const { thisYear, year, flows, span } = useCompound()
const target = computed(() => modelTarget.value)
const today = computed(() => plan.value.start ?? 0)

const path = computed(() => projectTotals({ today: today.value, ...flows.value, ...span.value }))
const last = computed(() => path.value[path.value.length - 1])

// Écart avec le montant visé, dans l'unité affichée ; rien si c'est lui que le plan calcule
const goal = computed(() => plan.value.amount * (planUnit.value === 'real' ? 1 : priceLevel(plan.value.inflation, plan.value.months)))
const reached = computed(() => last.value.total >= goal.value)
const goalText = computed(() => {
  if (!(goal.value > 0) || plan.value.solved === 'amount' || !(plan.value.months > 0)) return ''
  const gap = Math.abs(last.value.total - goal.value)
  return t(`planPages.compound.${reached.value ? 'over' : 'under'}`, { goal: formatAmount(goal.value), gap: formatAmount(gap) })
})

const chart = computed(() => targetGrowthOption(path.value, today.value, chartInk(theme.isDark.value ? 'dark' : 'light')))
const summary = computed(() =>
  t('targetPage.growth.summary', {
    year: year.value,
    total: formatAmount(last.value.total),
    added: formatAmount(last.value.contributions),
    interest: formatAmount(last.value.interest),
    withdrawn: formatAmount(last.value.withdrawals),
  }),
)

/* ---------- Fin des versements, retraits d'ici la date du plan ---------- */

const fields = computed(() => [
  { key: 'monthlyEnd', label: t('targetPage.settings.monthlyEnd'), min: thisYear, max: 2200, step: 1, round: 1, placeholder: String(year.value) },
  { key: 'withdrawal', label: t('targetPage.settings.withdrawal', { currency: currencyLabel() }), min: 0, max: 1e9, step: 500, round: 1, placeholder: '0' },
  { key: 'withdrawalStart', label: t('targetPage.settings.withdrawalStart'), min: thisYear, max: 2200, step: 1, round: 1, placeholder: String(thisYear + 1) },
  { key: 'withdrawalGrowth', label: t('targetPage.settings.withdrawalGrowth'), min: -10, max: 20, step: 0.5, round: 0.1, placeholder: String(plan.value.inflation) },
])
/** Champ vide : rien de réglé (null) ; sinon le nombre, arrondi au pas et borné. */
function change(field, raw) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  const rounded = Math.round(Math.round(value / field.round) * field.round * 1e6) / 1e6
  updateTarget({ [field.key]: text === '' || !Number.isFinite(value) ? null : Math.min(field.max, Math.max(field.min, rounded)) })
}

const endHint = computed(() =>
  target.value.monthlyEnd != null ? t('targetPage.settings.monthlyEndHint', { year: target.value.monthlyEnd }) : t('targetPage.settings.monthlyEndEmpty'),
)
const withdrawalHint = computed(() => {
  const amount = target.value.withdrawal ?? 0
  if (!(amount > 0)) return t('targetPage.settings.withdrawalEmpty')
  const start = target.value.withdrawalStart ?? thisYear + 1
  if (start > year.value) return t('targetPage.settings.withdrawalAfter', { start, year: year.value })
  return t('targetPage.settings.withdrawalHint', { amount: formatAmount(amount), start, growth: formatDecimal(target.value.withdrawalGrowth ?? plan.value.inflation) })
})
</script>
