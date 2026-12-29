<!--
  Un montant de la page Taxes : libellé, case de la déclaration en badge (`code`), champ en euros et aide « Où le
  trouver ? » dépliable. Vide = pas saisi (0 est une vraie valeur). Enregistré en quittant le champ.
  Privacy : le montant saisi est masqué tant que le champ n'est pas ouvert.
-->
<template>
  <div class="min-w-0">
    <label :for="id" class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-ink">
      {{ label }}
      <TaxCode v-if="code" :code="code" />
    </label>
    <div class="mt-1.5 flex items-center gap-2">
      <input
        :id="id"
        :type="hidden ? 'text' : 'number'"
        inputmode="decimal"
        min="0"
        max="1000000000"
        step="any"
        :value="hidden ? MASK : (modelValue ?? '')"
        :aria-describedby="invalid ? `${id}-erreur` : undefined"
        :aria-invalid="invalid || undefined"
        class="w-full min-w-0 rounded-lg border border-line-strong bg-paper px-3 py-2 text-right tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        :data-testid="id"
        @focus="focused = true"
        @blur="focused = false"
        @change="change"
      />
      <span class="shrink-0 text-sm text-ink-2">€</span>
    </div>
    <p v-if="invalid" :id="`${id}-erreur`" class="mt-1 text-sm text-danger">{{ t('taxes.form.invalid') }}</p>
    <details class="mt-1 text-sm" data-pdf-ignore>
      <summary class="cursor-pointer font-medium text-accent hover:text-accent-hover">{{ t('taxes.form.where') }}</summary>
      <p class="mt-1 text-ink-2">{{ help }}</p>
    </details>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import TaxCode from './TaxCode.vue'
import { MASK, privacyMode } from '../../lib/privacy.js'

const props = defineProps({
  id: { type: String, required: true },
  label: { type: String, required: true },
  code: { type: String, default: '' },
  help: { type: String, required: true },
  modelValue: { type: Number, default: null },
})
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()

const focused = ref(false)
const invalid = ref(false)
const hidden = computed(() => privacyMode.value && !focused.value && props.modelValue !== null)

function change(event) {
  const text = event.target.value.trim()
  const value = text === '' ? null : Number(text)
  invalid.value = event.target.validity?.badInput || (value !== null && !(value >= 0 && value <= 1e9))
  if (!invalid.value) emit('update:modelValue', value)
}
</script>
