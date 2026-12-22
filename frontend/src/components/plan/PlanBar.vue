<!--
  Bandeau « Ton plan », en haut de chaque page de Simulation et de Models (composables/usePlan.js, donné par le layout) :
  une ligne résume le plan ; « Modifier » ouvre le panneau des huit champs (PlanFields.vue), le même partout, et une
  valeur changée vaut pour toutes les pages. « Essayer » ouvre le même panneau pour cette page seulement : l'essai est
  signalé, on le garde dans le plan ou on revient au plan. Montants avec formatAmount (masqués par Privacy).
  Props : `units` : montre le choix monnaie d'aujourd'hui / courante (pages qui projettent) ; `trials` : propose l'essai.
-->
<template>
  <section
    class="rounded-xl border p-3 sm:p-4"
    :class="trial ? 'border-warning bg-paper' : 'border-line bg-accent-wash'"
    :aria-label="trial ? t('planBar.trialTitle') : t('planBar.title')"
    data-testid="plan-bar"
  >
    <div class="flex flex-col gap-3 md:flex-row md:items-center md:gap-x-4">
      <div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
        <p class="font-semibold" :class="trial ? 'text-warning' : 'text-accent'">{{ trial ? t('planBar.trialTitle') : t('planBar.title') }}</p>
        <p v-if="!ready" role="status" class="text-sm text-ink-2">{{ t('planBar.loading') }}</p>
        <ul v-else class="flex flex-wrap gap-1.5 sm:gap-2" aria-live="polite">
          <li
            v-for="item in items"
            :key="item.key"
            class="rounded-full border bg-paper px-2.5 py-0.5 text-sm font-semibold tabular-nums text-ink sm:px-3 sm:py-1"
            :class="item.changed ? 'border-warning' : 'border-line'"
            :data-testid="`plan-${item.key}`"
          >
            {{ item.text }}<span v-if="item.note" class="ml-1 font-normal text-ink-3">{{ item.note }}</span>
          </li>
        </ul>
      </div>
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <template v-if="trial">
          <AppButton size="sm" data-testid="plan-keep" @click="keep">{{ t('planBar.keep') }}</AppButton>
          <AppButton variant="secondary" size="sm" data-testid="plan-drop" @click="drop">{{ t('planBar.drop') }}</AppButton>
        </template>
        <AppButton
          v-if="trials"
          variant="secondary"
          size="sm"
          :aria-expanded="open === 'trial'"
          aria-controls="plan-panneau"
          data-testid="plan-try"
          @click="toggle('trial')"
        >
          {{ open === 'trial' ? t('planBar.close') : trial ? t('planBar.editTrial') : t('planBar.try') }}
        </AppButton>
        <AppButton v-if="!trial" size="sm" :aria-expanded="open === 'plan'" aria-controls="plan-panneau" data-testid="plan-edit" @click="toggle('plan')">
          {{ open === 'plan' ? t('planBar.close') : t('planBar.edit') }}
        </AppButton>
      </div>
    </div>

    <div v-if="open && ready" id="plan-panneau" class="mt-4 border-t border-line pt-4">
      <p class="mb-4 max-w-3xl text-sm text-ink-2">{{ open === 'trial' ? t('planBar.trialLead') : t('planBar.lead') }}</p>
      <PlanFields :mode="open" />
    </div>
    <p v-if="error" role="alert" class="mt-3 text-sm text-danger">{{ t('planBar.saveError', { message: error }) }}</p>

    <div v-if="units && ready" class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3">
      <SegmentedControl :model-value="planUnit" :options="unitOptions" :label="t('planBar.unit')" compact @update:model-value="setPlanUnit" />
      <p class="text-sm text-ink-2">{{ t(`planBar.unitHelp.${planUnit}`, { inflation: formatDecimal(current.inflation) }) }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../ui/AppButton.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import PlanFields from './PlanFields.vue'
import { usePlan } from '../../composables/usePlan.js'
import { sourceName } from '../../composables/useTestedPortfolio.js'
import { formatAmount, formatDecimal, formatMonthYear } from '../../lib/format.js'
import { PLAN_UNITS, planUnit, setPlanUnit } from '../../lib/plan.js'

defineProps({
  units: { type: Boolean, default: false },
  trials: { type: Boolean, default: true },
})

const { t } = useI18n()
const { ready, base, current, trial, page, keepTrial, dropTrial, error } = usePlan()

const open = ref('') // '' (replié), 'plan' ou 'trial'
const toggle = (mode) => (open.value = open.value === mode ? '' : mode)
watch(page, () => (open.value = ''))

const unitOptions = computed(() => PLAN_UNITS.map((unit) => ({ value: unit, label: t(`planBar.units.${unit}`) })))

const TEXT = {
  amount: (plan) => formatAmount(plan.amount),
  date: (plan) => (plan.date ? formatMonthYear(plan.date) : t('planBar.unreachable')),
  monthly: (plan) => t('planBar.perMonth', { amount: formatAmount(plan.monthly) }),
  rate: (plan) => t('planBar.rate', { rate: formatDecimal(plan.rate) }),
  inflation: (plan) => t('planBar.inflation', { rate: formatDecimal(plan.inflation) }),
  withdrawalRate: (plan) => t('planBar.withdrawal', { rate: formatDecimal(plan.withdrawalRate) }),
  start: (plan) => t('planBar.start', { amount: formatAmount(plan.start) }),
  source: (plan) => sourceName(plan.source),
}
// Toujours montrés : montant, date, versement, rendement et portefeuille ; les autres quand ils sortent de l'ordinaire
const ALWAYS = ['amount', 'date', 'monthly', 'rate', 'source']
const items = computed(() =>
  Object.keys(TEXT)
    .map((key) => {
      const changed = Boolean(trial.value) && current.value[key] !== base.value[key]
      const solved = current.value.solved === key && !current.value.unreachable
      const shown = ALWAYS.includes(key) || changed || (key === 'start' && current.value.origin.start === 'mine')
      const note = changed ? t('planBar.instead', { value: TEXT[key](base.value) }) : solved ? t('planBar.solved') : ''
      return { key, changed, shown, note, text: TEXT[key](current.value) }
    })
    .filter((item) => item.shown),
)

async function keep() {
  if (await keepTrial()) open.value = ''
}
function drop() {
  dropTrial()
  open.value = ''
}
</script>
