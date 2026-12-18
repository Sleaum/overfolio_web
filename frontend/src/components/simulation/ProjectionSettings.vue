<!--
  Départ, versement mensuel et objectif des méthodes de Simulation qui projettent ton patrimoine (Scenarios,
  Bootstrap, Regimes, Macro factors). `settings` : prefs.projection de la page (modifié en place) ; `hints` et `reset` :
  composables/useProjection.js. Montants dans la devise d'affichage.
-->
<template>
  <fieldset class="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
    <legend class="sr-only">{{ t('projectionInputs.legend') }}</legend>
    <div v-for="field in FIELDS" :key="field.key">
      <label :for="`${id}-${field.key}`" class="block text-sm font-medium text-ink">{{ t(`projectionInputs.${field.key}`) }}</label>
      <div class="mt-1 flex items-center gap-2">
        <input
          :id="`${id}-${field.key}`"
          v-model.number="settings[field.key]"
          type="number"
          :step="field.step"
          :min="field.min"
          inputmode="decimal"
          :aria-describedby="`${id}-${field.key}-aide`"
          class="w-full rounded-lg border border-line-strong bg-paper px-3 py-2 text-right tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <span class="shrink-0 text-sm text-ink-2">{{ field.suffix }}</span>
      </div>
      <p :id="`${id}-${field.key}-aide`" class="mt-1 text-sm text-ink-3">{{ field.hint }}</p>
    </div>
    <div>
      <label :for="`${id}-goalDate`" class="block text-sm font-medium text-ink">{{ t('projectionInputs.goalDate') }}</label>
      <input
        :id="`${id}-goalDate`"
        v-model="settings.goalDate"
        type="date"
        class="mt-1 w-full rounded-lg border border-line-strong bg-paper px-3 py-2 tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
      <button type="button" class="mt-2 text-sm font-semibold text-accent underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent" @click="emit('reset')">
        {{ t('projectionInputs.reset') }}
      </button>
    </div>
    <!-- Objectif, date et versement gardés sur ton compte : proposés partout (lib/goal.js) -->
    <GoalSaveButton class="sm:col-span-2 lg:col-span-4" :amount="settings.goalAmount" :date="settings.goalDate" :monthly="settings.contribution" />
  </fieldset>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { currencySymbol } from '../../lib/format.js'
import GoalSaveButton from './GoalSaveButton.vue'

const props = defineProps({
  settings: { type: Object, required: true },
  hints: { type: Object, required: true },
  id: { type: String, default: 'projection' },
})
const emit = defineEmits(['reset'])
const { t } = useI18n()

const FIELDS = computed(() => [
  { key: 'start', step: 1000, min: 0, suffix: currencySymbol(), hint: props.hints.start },
  { key: 'contribution', step: 50, suffix: t('projectionInputs.perMonth', { currency: currencySymbol() }), hint: props.hints.contribution },
  { key: 'goalAmount', step: 1000, min: 0, suffix: currencySymbol(), hint: props.hints.goal },
])
</script>
