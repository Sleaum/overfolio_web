<!--
  Synthèse de ton plan, sous le menu de Plan : même présentation que « Chiffres » sous le menu de Charts
  (SideFigures.vue), une ligne par valeur, repliable (préférence planSummary). Rien ne s'y saisit : le titre d'un
  groupe mène à ses champs, sur « Your plan ». Essai en cours : signalé, à garder ou à oublier ici aussi.
  Props : `units` : choix monnaie d'aujourd'hui / courante (pages qui projettent). Montants avec formatAmount (Privacy).
  Sur petit écran, repliée tant qu'on ne l'ouvre pas : la page d'abord. Hors du PDF : le layout y écrit son résumé.
-->
<template>
  <details class="mt-6 lg:px-3" :open="open" data-testid="plan-summary" data-pdf-ignore @toggle="onToggle">
    <summary class="cursor-pointer select-none text-xs font-semibold uppercase tracking-wide hover:text-ink" :class="trial ? 'text-warning' : 'text-ink-3'">
      {{ trial ? t('planBar.trialTitle') : t('planBar.title') }}
    </summary>

    <div v-if="trial" class="mt-2 flex flex-wrap gap-2">
      <AppButton size="sm" data-testid="plan-keep" @click="keepTrial">{{ t('planBar.keep') }}</AppButton>
      <AppButton variant="secondary" size="sm" data-testid="plan-drop" @click="dropTrial">{{ t('planBar.drop') }}</AppButton>
    </div>

    <p v-if="!ready" role="status" class="mt-2 text-sm text-ink-2">{{ t('planBar.loading') }}</p>
    <dl v-else class="mt-2 max-w-md text-sm">
      <div v-for="group in groups" :key="group.key" class="border-t border-line py-1 first:border-t-0" :data-testid="`plan-summary-${group.key}`">
        <div class="py-1 font-semibold text-ink">
          <dt><PlanLink :group="group.key">{{ group.title }}</PlanLink></dt>
        </div>
        <div v-for="row in group.rows" :key="row.key" class="flex flex-wrap items-baseline justify-between gap-x-2 py-1" :title="row.note || undefined">
          <dt class="text-ink-2">{{ row.label }}<span v-if="row.note" class="ml-1 text-xs text-ink-3">({{ row.note }})</span></dt>
          <dd class="ml-auto whitespace-nowrap text-right font-semibold tabular-nums" :class="row.changed ? 'text-warning' : 'text-ink'">{{ row.value }}</dd>
        </div>
      </div>
    </dl>

    <div v-if="units && ready" class="border-t border-line pt-3">
      <SegmentedControl :model-value="planUnit" :options="unitOptions" :label="t('planBar.unit')" compact @update:model-value="setPlanUnit" />
      <p class="mt-1 text-xs text-ink-3">{{ t(`planBar.unitHelp.${planUnit}`, { inflation: formatDecimal(current.inflation) }) }}</p>
    </div>
    <p v-if="error" role="alert" class="mt-2 text-sm text-danger">{{ t('planBar.saveError', { message: error }) }}</p>
  </details>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../ui/AppButton.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import PlanLink from './PlanLink.vue'
import { usePlan } from '../../composables/usePlan.js'
import { usePlanSummary } from '../../composables/usePlanSummary.js'
import { formatDecimal } from '../../lib/format.js'
import { readPreference, writePreference } from '../../lib/preferences.js'
import { PLAN_UNITS, planUnit, setPlanUnit } from '../../lib/plan.js'

defineProps({
  units: { type: Boolean, default: false },
})

const { t } = useI18n()
const { ready, current, trial, keepTrial, dropTrial, error } = usePlan()
const groups = usePlanSummary()
// Comme « Chiffres » : ouverte sur grand écran, sauf si tu l'as repliée
const wide = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches !== false
const open = ref(wide && readPreference('planSummary') !== 'closed')
function onToggle(event) {
  open.value = event.target.open
  if (wide) writePreference('planSummary', open.value ? null : 'closed')
}
const unitOptions = computed(() => PLAN_UNITS.map((unit) => ({ value: unit, label: t(`planBar.units.${unit}`) })))
</script>
