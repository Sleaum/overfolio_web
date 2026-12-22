<!--
  Portefeuille à tester pas encore prêt (méthodes de Projection et de Risk) : la feuille se charge, ou le portefeuille choisi ne
  peut pas être testé (feuille illisible ou vide, cible pas réglée, rien qui ait un historique). `state` vient de
  composables/useTestedPortfolio.js ; le bouton émet `fallback` pour tester le 60/40 à la place.
-->
<template>
  <div v-if="state.status === 'loading'" role="status" class="flex h-64 items-center justify-center rounded-xl bg-wash text-ink-2 motion-safe:animate-pulse">
    {{ t('testedPortfolio.loading') }}
  </div>
  <div v-else-if="state.status === 'unavailable'" role="alert" class="max-w-3xl rounded-xl border border-line bg-paper p-5 shadow-soft sm:p-6">
    <p class="font-semibold text-ink">{{ t('testedPortfolio.unavailable.title') }}</p>
    <p class="mt-1 text-ink-2">{{ state.message }}</p>
    <div class="mt-4 flex flex-wrap gap-3">
      <AppButton v-if="state.link" :to="state.link.to" variant="secondary" size="sm">{{ state.link.label }}</AppButton>
      <AppButton variant="secondary" size="sm" @click="emit('fallback')">{{ t('testedPortfolio.unavailable.tryModel') }}</AppButton>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import AppButton from '../ui/AppButton.vue'

defineProps({
  state: { type: Object, required: true },
})
const emit = defineEmits(['fallback'])
const { t } = useI18n()
</script>
