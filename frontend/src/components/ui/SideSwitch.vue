<!--
  Financier ou usage : deux boutons côte à côte, une courbe (tes placements) et une maison (les biens que tu utilises),
  chacun avec la couleur de son patrimoine sur tout le site (bleu, jaune). Le côté choisi est allumé et annoncé par
  aria-pressed ; `side` à 'mixed' (partagé) : aucun des deux. `name` : ce que l'on range, pour les lecteurs d'écran.
  Événement `choose` : true pour l'usage, false pour le financier (rien si le côté est déjà choisi).
-->
<template>
  <span role="group" :aria-label="name" class="inline-flex shrink-0 rounded-lg border border-line-strong bg-wash p-0.5">
    <button
      v-for="option in OPTIONS"
      :key="option.side"
      type="button"
      class="inline-flex h-9 w-11 items-center justify-center rounded-md transition-colors lg:h-7 lg:w-8"
      :class="option.side === side ? option.on : 'text-ink-3 hover:text-ink'"
      :aria-pressed="option.side === side"
      :aria-label="t(option.label)"
      :title="t(option.label)"
      :data-side="option.side"
      @click="option.side !== side && emit('choose', option.side === 'usage')"
    >
      <SideIcon :side="option.side" />
    </button>
  </span>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import SideIcon from './SideIcon.vue'

defineProps({
  side: { type: String, required: true }, // 'financial', 'usage' ou 'mixed'
  name: { type: String, required: true },
})
const emit = defineEmits(['choose'])

const { t } = useI18n()

const OPTIONS = [
  { side: 'financial', label: 'usageWealth.sideFinancial', on: 'bg-accent-wash text-accent' },
  { side: 'usage', label: 'usageWealth.sideUsage', on: 'bg-usage-wash text-usage-ink' },
]
</script>
