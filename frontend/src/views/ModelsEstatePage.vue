<!--
  Page « Estate » de la rubrique Models (/models/estate, menu à gauche : ModelsLayout.vue) : la transmission de ton
  patrimoine. Des informations chiffrées d'après les règles françaises de lib/estateRules.js (date de vérification en
  haut de la page), pas un conseil : le notaire reste celui qui valide. Toujours en net (actifs moins dettes : on
  transmet ce qui reste), patrimoine financier et d'usage ensemble ; calculs en euros (lib/estate.js), montants
  affichés dans la devise d'affichage. Réglages gardés sur le profil (estate, lib/estateSettings.js).
  1. Ta famille (components/estate/EstateFamily.vue).
  2. Ta succession aujourd'hui (components/estate/EstateSuccession.vue) : qui reçoit quoi, droits par héritier, et les
     droits selon le nombre d'enfants.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.modelsEstate') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('estatePage.lead') }}</p>
      <p class="mt-2 text-sm text-ink-3">{{ t('estatePage.disclaimer', { date: formatDateLong(RULES_CHECKED) }) }}</p>
    </header>

    <EstateFamily />

    <div v-if="loading" role="status" class="mt-10 h-48 rounded-xl bg-wash motion-safe:animate-pulse">
      <span class="sr-only">{{ t('modelsPage.compare.loading') }}</span>
    </div>
    <p v-else-if="wealth === null" class="mt-10 rounded-xl border border-line bg-paper p-6 text-ink-2">{{ t('estatePage.noData') }}</p>
    <p v-else-if="!params" class="mt-10 rounded-xl border border-line bg-paper p-6 text-ink-2" data-testid="estate-no-rate">{{ t('estatePage.noRate', { currency: displayCurrency }) }}</p>
    <template v-else>
      <EstateSuccession :params="params" :to-display="toDisplay" :wealth="wealth" :residence="residence" :share="estateSettings.share ?? 100" />
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import EstateFamily from '../components/estate/EstateFamily.vue'
import EstateSuccession from '../components/estate/EstateSuccession.vue'
import { useTable } from '../composables/useTable.js'
import { convertLatest, displayCurrency } from '../lib/displayCurrency.js'
import { estateParams, residenceValue } from '../lib/estate.js'
import { RULES_CHECKED } from '../lib/estateRules.js'
import { estateSettings } from '../lib/estateSettings.js'
import { formatDateLong } from '../lib/format.js'
import { currentAmounts } from '../lib/target.js'
import { splitUsage, usageSubtypes } from '../lib/usageWealth.js'

const { t } = useI18n()

const today = new Date().toISOString().slice(0, 10)

const portfolio = useTable('portfolio')
const loading = computed(() => !portfolio.data.value && !portfolio.error.value)

// Patrimoine net (financier et d'usage), dans la devise d'affichage ; null sans montants
const wealth = computed(() => {
  const split = splitUsage(portfolio.data.value, usageSubtypes.value, 'net')
  if (split) return split.financial + split.usage
  return currentAmounts(portfolio.data.value, 'types', 'net')?.total ?? null
})
// Ta résidence principale : ton immobilier d'usage, net de son prêt
const residence = computed(() => residenceValue(portfolio.data.value, usageSubtypes.value))

// Les règles sont en euros : conversion au dernier taux connu (null sans taux)
const toEur = (amount) => convertLatest(amount, displayCurrency.value, 'EUR')
const toDisplay = (eur) => convertLatest(eur, 'EUR', displayCurrency.value) ?? 0

const params = computed(() => {
  if (wealth.value === null) return null
  const wealthEur = toEur(wealth.value)
  const residenceEur = toEur(residence.value)
  if (wealthEur === null || residenceEur === null) return null
  return estateParams(estateSettings.value, { wealth: wealthEur, residence: residenceEur, today })
})
</script>
