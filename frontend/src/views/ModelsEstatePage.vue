<!--
  Page « Estate » de la rubrique Models (/models/estate, menu à gauche : ModelsLayout.vue) : la transmission de ton
  patrimoine. Des informations chiffrées d'après les règles françaises de lib/estateRules.js (date de vérification en
  haut de la page), pas un conseil : le notaire reste celui qui valide. Toujours en net (actifs moins dettes : on
  transmet ce qui reste), patrimoine financier et d'usage ensemble ; calculs en euros (lib/estate.js), montants
  affichés dans la devise d'affichage. Réglages gardés sur le profil (estate, lib/estateSettings.js).
  1. Ta famille (components/estate/EstateFamily.vue).
  2. Ta succession aujourd'hui (components/estate/EstateSuccession.vue) : qui reçoit quoi, droits par héritier
     (succession, assurance vie), et les droits selon le nombre d'enfants.
  3. Par actif (components/estate/EstateAssets.vue) : le régime de chaque ligne de portfolio (lib/estateAssets.js),
     tes contrats d'assurance vie, et les droits qu'entraîne chaque ligne.
  4. Calendrier de donations (components/estate/EstateGifts.vue, lib/estateGifts.js) : tes donations, ce que tu peux
     donner sans droits, le calendrier jusqu'à tes 90 ans, et ce qu'il change face à une transmission au décès.
  5. Risques (components/estate/EstateRisks.vue, lib/estateRisks.js) : liquidité, indivision, concentration, cryptos,
     démarches et risque législatif. Avec « calculer avec les règles en discussion », un bandeau le rappelle en haut.
  6. Selon le pays (components/estate/EstateCountries.vue, lib/estate/countries/) : la même succession en France et en
     Thaïlande, selon où vit chacun.
  7. Montages (components/estate/EstateStructures.vue, lib/estateStructures.js) : SCI, société civile de portefeuille,
     trust ; ce que rapporte la donation de la nue-propriété des parts face au coût annuel.
  8. Durabilité (components/estate/EstateDurability.vue, lib/estateDurability.js) : deux générations, le niveau de vie
     de chaque enfant, la gouvernance familiale.
  9. Dossier de transmission (components/estate/EstateDossier.vue) : interlocuteurs, documents, accès aux cryptos
     (jamais de secret), et la feuille à imprimer ou enregistrer en PDF pour tes proches.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.modelsEstate') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('estatePage.lead') }}</p>
      <p class="mt-2 text-sm text-ink-3">{{ t('estatePage.disclaimer', { date: formatDateLong(RULES_CHECKED) }) }}</p>
      <p v-if="estateSettings.proposed" class="mt-3 rounded-lg bg-wash px-4 py-3 text-sm font-medium text-warning" data-testid="estate-proposed-banner">{{ t('estatePage.proposedBanner') }}</p>
    </header>

    <EstateFamily />

    <div v-if="loading" role="status" class="mt-10 h-48 rounded-xl bg-wash motion-safe:animate-pulse">
      <span class="sr-only">{{ t('modelsPage.compare.loading') }}</span>
    </div>
    <p v-else-if="wealth === null" class="mt-10 rounded-xl border border-line bg-paper p-6 text-ink-2">{{ t('estatePage.noData') }}</p>
    <p v-else-if="!params" class="mt-10 rounded-xl border border-line bg-paper p-6 text-ink-2" data-testid="estate-no-rate">{{ t('estatePage.noRate', { currency: displayCurrency }) }}</p>
    <template v-else>
      <EstateSuccession :params="params" :result="result" :to-display="toDisplay" :wealth="wealth" :share="estateSettings.share ?? 100" />
      <EstateAssets :lines="lines" :result="result" :share="share" :to-display="toDisplay" :to-eur="toEur" :birth-year="fireSettings.birthYear ?? null" />
      <EstateGifts :totals="totals" :to-display="toDisplay" />
      <EstateRisks :lines="lines" :params="params" :result="result" :share="share" :to-display="toDisplay" :to-eur="toEur" />
      <EstateCountries :result="result" :to-display="toDisplay" />
      <EstateStructures :lines="lines" :params="params" :share="share" :to-display="toDisplay" :to-eur="toEur" />
      <EstateDurability :params="params" :result="result" :to-display="toDisplay" :to-eur="toEur" />
      <EstateDossier :lines="lines" :result="result" :to-display="toDisplay" />
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import EstateAssets from '../components/estate/EstateAssets.vue'
import EstateCountries from '../components/estate/EstateCountries.vue'
import EstateDossier from '../components/estate/EstateDossier.vue'
import EstateDurability from '../components/estate/EstateDurability.vue'
import EstateFamily from '../components/estate/EstateFamily.vue'
import EstateGifts from '../components/estate/EstateGifts.vue'
import EstateRisks from '../components/estate/EstateRisks.vue'
import EstateStructures from '../components/estate/EstateStructures.vue'
import EstateSuccession from '../components/estate/EstateSuccession.vue'
import { useTable } from '../composables/useTable.js'
import { convertLatest, displayCurrency } from '../lib/displayCurrency.js'
import { estateParams, succession } from '../lib/estate.js'
import { assetLines, assetTotals } from '../lib/estateAssets.js'
import { RULES_CHECKED } from '../lib/estateRules.js'
import { estateSettings } from '../lib/estateSettings.js'
import { fireSettings } from '../lib/fireSettings.js'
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
// Lignes de portfolio et leur régime de transmission (montants de la devise d'affichage)
const lines = computed(() => assetLines(portfolio.data.value, usageSubtypes.value, estateSettings.value.assetRegimes ?? {}))
const share = computed(() => (estateSettings.value.share ?? 100) / 100)

// Les règles sont en euros : conversion au dernier taux connu (null sans taux)
const toEur = (amount) => convertLatest(amount, displayCurrency.value, 'EUR')
const toDisplay = (eur) => convertLatest(eur, 'EUR', displayCurrency.value) ?? 0

// Ce qui est dans la succession, ta résidence, tes parts Dutreil et tes contrats d'assurance vie, en euros
const totals = computed(() => {
  if (wealth.value === null || toEur(1) === null) return null
  const linesEur = lines.value.map((line) => ({ ...line, value: toEur(line.value), gross: toEur(line.gross) }))
  return assetTotals(linesEur, { share: share.value, contracts: estateSettings.value.insurance ?? {} })
})
const params = computed(() => (totals.value ? estateParams(estateSettings.value, { totals: totals.value, today }) : null))
const result = computed(() => (params.value ? succession(params.value) : null))
</script>
