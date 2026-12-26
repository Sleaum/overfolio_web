<!--
  Projection, méthode « Compound » (/plan/projection/compound, rubrique Plan : PlanLayout.vue) : ton plan à rendement
  constant, le montant à sa date (aujourd'hui + versements + intérêts composés − retraits), son détail et l'écart avec ton
  objectif. Le graphique année par année est dans Your plan. Calculs : composables/useCompound.js, projectTotals de
  lib/target.js.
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
    <section class="mt-8 max-w-xl rounded-xl border border-line bg-paper p-5 shadow-soft" aria-labelledby="titre-projete" aria-live="polite">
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

    <p class="mt-6 text-sm text-ink-2" data-testid="compound-flows">
      {{ t('planPages.compound.flows', { end: dates.monthlyEnd, start: dates.withdrawalStart }) }}
      <PlanLink group="savings">{{ t('planPages.compound.chart') }}</PlanLink>
    </p>
    <p class="mt-6 text-sm text-ink-3">{{ t('simulationPage.notAdvice') }}</p>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
import { useCompound } from '../composables/useCompound.js'
import { usePlan } from '../composables/usePlan.js'
import { formatAmount, formatDecimal } from '../lib/format.js'
import PlanLink from '../components/plan/PlanLink.vue'
import { planUnit, priceLevel } from '../lib/plan.js'
import { projectTotals } from '../lib/target.js'

const { t } = useI18n()
const { ready, current: plan } = usePlan()
const { year, flows, span, dates } = useCompound()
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
</script>
