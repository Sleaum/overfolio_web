<!--
  Choix Financier / Usage d'un type d'actif ou d'un sous-type (tableau de UsageSplit.vue) : deux boutons
  (aria-pressed). `side` : 'financial', 'usage' ou 'mixed' (un type d'actif dont les sous-types sont partagés : aucun
  bouton enfoncé, « Mixte » à côté). Émet `choose` avec 'financial' ou 'usage'.
-->
<template>
  <div class="inline-flex items-center gap-2">
    <span v-if="side === 'mixed'" class="text-xs font-semibold text-ink-3">{{ t('usageWealth.mixed') }}</span>
    <div role="group" :aria-label="label" class="inline-flex gap-0.5 rounded-full border border-line-strong bg-wash p-0.5">
      <button
        v-for="option in OPTIONS"
        :key="option.side"
        type="button"
        class="min-h-[38px] rounded-full px-3.5 text-[0.8125rem] font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
        :class="side === option.side ? option.on : 'text-ink-2 hover:text-ink'"
        :aria-pressed="side === option.side"
        @click="$emit('choose', option.side)"
      >
        {{ t(option.label) }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

defineProps({
  side: { type: String, required: true },
  label: { type: String, required: true },
})
defineEmits(['choose'])

const { t } = useI18n()

// Financier : la couleur du patrimoine financier (accent) ; usage : son gris (comme la barre de UsageSummary.vue)
const OPTIONS = [
  { side: 'financial', label: 'usageWealth.financialChoice', on: 'bg-accent text-on-accent' },
  { side: 'usage', label: 'usageWealth.usageChoice', on: 'bg-ink-3 text-on-accent' },
]
</script>
