<!--
  « Garder comme ton objectif » : garde le montant visé, sa date et le versement mensuel sur ton compte (lib/goal.js),
  en devise d'affichage. Ils sont ensuite proposés par Monte Carlo, Scenarios, Bootstrap, Regimes et Macro factors,
  sur tous tes appareils. Utilisé par ProjectionSettings.vue et la page Monte Carlo.
-->
<template>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" data-testid="goal-save">
    <button
      type="button"
      class="rounded-lg border border-line-strong px-3 py-1.5 font-semibold text-ink hover:bg-wash focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
      :disabled="!valid || saving"
      @click="save"
    >
      {{ t('goal.save') }}
    </button>
    <span v-if="goalSetting.error.value" role="alert" class="text-danger">{{ goalSetting.error.value }}</span>
    <span v-else-if="isSaved" class="text-ink-2" aria-live="polite">{{ t('goal.saved') }}</span>
    <span v-else class="text-ink-3">{{ t('goal.saveHint') }}</span>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { displayCurrency } from '../../lib/displayCurrency.js'
import { goalFor, goalSetting, profileGoal, saveGoal } from '../../lib/goal.js'

const { t } = useI18n()

const props = defineProps({
  amount: { type: [Number, String], default: null }, // montant visé
  date: { type: String, default: '' }, // AAAA-MM-JJ
  monthly: { type: [Number, String], default: null }, // versement mensuel
})

const saving = ref(false)
const valid = computed(() => Number(props.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(props.date ?? ''))
// Déjà gardé tel quel (dans cette devise)
const isSaved = computed(() => {
  const mine = goalFor(profileGoal.value, displayCurrency.value)
  return mine.amount === Number(props.amount) && mine.iso === props.date && mine.monthly === (Number(props.monthly) || 0)
})

async function save() {
  saving.value = true
  await saveGoal({ amount: props.amount, date: props.date, monthly: props.monthly }, displayCurrency.value)
  saving.value = false
}
</script>
