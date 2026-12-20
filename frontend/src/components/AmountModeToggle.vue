<!--
  Bouton Brut / Net (lib/amounts.js), en haut du menu des rubriques Charts et Models : montants bruts (tes actifs)
  ou nets (actifs moins dettes), avec une phrase qui dit ce que le choix change. Choix gardé par le navigateur.
  `page` : clé de la page ouverte (menu de Charts ou de Models). Sur une page que le bouton ne change pas
  (FIXED_AMOUNT_PAGES : Performance, Strategy, Volatility, Budget, FIRE, Estate), le bouton laisse la place à une phrase qui
  dit pourquoi.
-->
<template>
  <div v-if="fixed" class="mb-5 lg:px-3" data-testid="amount-mode-fixed">
    <p class="text-sm font-medium text-ink">{{ t('amounts.label') }}</p>
    <p class="mt-1 max-w-xs text-xs text-ink-3">{{ fixedNote }}</p>
  </div>
  <div v-else class="mb-5 lg:px-3">
    <SegmentedControl
      :model-value="amountMode"
      :options="options"
      :label="t('amounts.label')"
      @update:model-value="setAmountMode"
    />
    <p class="mt-2 max-w-xs text-xs text-ink-3">{{ t(`amounts.help.${amountMode}`) }}</p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import SegmentedControl from './ui/SegmentedControl.vue'
import { AMOUNT_MODES, FIXED_AMOUNT_PAGES, amountMode, setAmountMode } from '../lib/amounts.js'

const props = defineProps({
  page: { type: String, default: '' }, // clé de menu de la page ouverte (Charts) ; vide = le bouton s'applique
})

const { t } = useI18n()
const fixed = computed(() => FIXED_AMOUNT_PAGES[props.page] ?? null)
const NOTES = {
  net: () => t('amounts.fixed.net'),
  stocks: () => t('amounts.fixed.stocks'),
  prices: () => t('amounts.fixed.prices'),
  flows: () => t('amounts.fixed.flows'),
}
const fixedNote = computed(() => (fixed.value ? NOTES[fixed.value]() : ''))
const options = computed(() => AMOUNT_MODES.map((mode) => ({ value: mode, label: t(`amounts.mode.${mode}`) })))
</script>
