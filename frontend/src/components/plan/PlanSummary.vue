<!--
  Synthèse de ton plan, sous le menu de Plan : les valeurs en vigueur, groupe par groupe ; rien ne s'y saisit. Le titre
  d'un groupe mène à ses champs, sur « Your plan ». Essai en cours : signalé, à garder ou à oublier ici aussi.
  Props : `units` : choix monnaie d'aujourd'hui / courante (pages qui projettent). Montants avec formatAmount (Privacy).
  Sur petit écran, repliée : la page d'abord. Hors du PDF : le layout y écrit son résumé.
-->
<template>
  <section
    class="mt-4 rounded-xl border bg-paper lg:mt-6"
    :class="trial ? 'border-warning' : 'border-line'"
    :aria-label="trial ? t('planBar.trialTitle') : t('planBar.title')"
    data-testid="plan-summary"
    data-pdf-ignore
  >
    <div class="px-3 py-2">
      <div class="flex items-center justify-between gap-2">
        <p class="font-semibold" :class="trial ? 'text-warning' : 'text-accent'">{{ trial ? t('planBar.trialTitle') : t('planBar.title') }}</p>
        <button
          type="button"
          class="text-sm font-semibold text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
          :aria-expanded="unfolded"
          aria-controls="plan-synthese"
          data-testid="plan-unfold"
          @click="unfolded = !unfolded"
        >
          {{ unfolded ? t('simulationPage.hide') : t('simulationPage.show') }}
        </button>
      </div>
      <div v-if="trial" class="mt-2 flex flex-wrap gap-2">
        <AppButton size="sm" data-testid="plan-keep" @click="keepTrial">{{ t('planBar.keep') }}</AppButton>
        <AppButton variant="secondary" size="sm" data-testid="plan-drop" @click="dropTrial">{{ t('planBar.drop') }}</AppButton>
      </div>
    </div>

    <div id="plan-synthese" :class="unfolded ? '' : 'max-lg:hidden'">
      <p v-if="!ready" role="status" class="border-t border-line px-3 py-3 text-sm text-ink-2">{{ t('planBar.loading') }}</p>
      <dl v-else class="border-t border-line">
        <div v-for="group in groups" :key="group.key" class="border-b border-line px-3 py-2 last:border-b-0">
          <dt class="text-sm">
            <PlanLink :group="group.key">{{ group.title }}</PlanLink>
          </dt>
          <dd class="text-xs tabular-nums" :class="group.changed ? 'text-warning' : 'text-ink-2'" :data-testid="`plan-summary-${group.key}`">{{ group.text }}</dd>
        </div>
      </dl>
      <div v-if="units && ready" class="border-t border-line px-3 py-3">
        <SegmentedControl :model-value="planUnit" :options="unitOptions" :label="t('planBar.unit')" compact @update:model-value="setPlanUnit" />
        <p class="mt-1 text-xs text-ink-3">{{ t(`planBar.unitHelp.${planUnit}`, { inflation: formatDecimal(current.inflation) }) }}</p>
      </div>
    </div>
    <p v-if="error" role="alert" class="px-3 py-2 text-sm text-danger">{{ t('planBar.saveError', { message: error }) }}</p>
  </section>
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
import { PLAN_UNITS, planUnit, setPlanUnit } from '../../lib/plan.js'

defineProps({
  units: { type: Boolean, default: false },
})

const { t } = useI18n()
const { ready, current, trial, keepTrial, dropTrial, error } = usePlan()
const groups = usePlanSummary()
const unfolded = ref(false)
const unitOptions = computed(() => PLAN_UNITS.map((unit) => ({ value: unit, label: t(`planBar.units.${unit}`) })))
</script>
