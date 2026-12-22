<!-- Champ numérique avec libellé, unité et aide (réglages avancés des simulations). v-model : le nombre saisi. -->
<template>
  <div>
    <label :for="id" class="block text-sm font-medium text-ink">{{ label }}</label>
    <div class="mt-1 flex items-center gap-2">
      <input
        :id="id"
        type="number"
        :step="step"
        :value="modelValue"
        :aria-describedby="hint ? `${id}-aide` : undefined"
        class="w-full rounded-lg border border-line-strong bg-paper px-3 py-2 text-right tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        @input="input"
      />
      <span class="shrink-0 text-sm text-ink-2">{{ suffix }}</span>
    </div>
    <p v-if="hint" :id="`${id}-aide`" class="mt-1 text-sm text-ink-3">{{ hint }}</p>
  </div>
</template>

<script setup>
defineProps({
  id: { type: String, required: true },
  label: { type: String, required: true },
  suffix: { type: String, default: '' },
  hint: { type: String, default: '' },
  step: { type: Number, default: 1 },
  modelValue: { type: Number, default: 0 },
})
const emit = defineEmits(['update:modelValue'])

function input(event) {
  const value = event.target.valueAsNumber
  if (Number.isFinite(value)) emit('update:modelValue', value)
}
</script>
