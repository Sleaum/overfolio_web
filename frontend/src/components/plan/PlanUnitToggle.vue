<!--
  Bouton « Valeur d'aujourd'hui / Valeur courante » (planUnit de lib/plan.js), en haut du menu de Plan, à la place du
  bouton Brut / Net de Charts (AmountModeToggle.vue) et avec la même présentation : montants futurs sans ou avec
  l'inflation de ton plan, et une phrase qui dit ce que le choix change. Un seul bouton pour toute la rubrique ; choix
  gardé par le navigateur.
  `applies` : faux sur une page qui ne projette aucun montant (Risk) : une phrase prend la place du bouton.
-->
<template>
  <div class="mb-5 lg:px-3" :data-testid="applies ? 'plan-unit' : 'plan-unit-fixed'" data-pdf-ignore>
    <template v-if="applies">
      <SegmentedControl :model-value="planUnit" :options="options" :label="t('planBar.unit')" compact @update:model-value="setPlanUnit" />
      <p class="mt-2 max-w-xs text-xs text-ink-3">{{ t(`planBar.unitHelp.${planUnit}`, { inflation: formatDecimal(current.inflation) }) }}</p>
    </template>
    <template v-else>
      <p class="text-sm font-medium text-ink">{{ t('amounts.label') }}</p>
      <p class="mt-1 max-w-xs text-xs text-ink-3">{{ t('planBar.unitFixed') }}</p>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import SegmentedControl from '../ui/SegmentedControl.vue'
import { usePlan } from '../../composables/usePlan.js'
import { formatDecimal } from '../../lib/format.js'
import { PLAN_UNITS, planUnit, setPlanUnit } from '../../lib/plan.js'

defineProps({
  applies: { type: Boolean, default: true },
})

const { t } = useI18n()
const { current } = usePlan()
const options = computed(() => PLAN_UNITS.map((unit) => ({ value: unit, label: t(`planBar.units.${unit}`) })))
</script>
