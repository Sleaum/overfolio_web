<!--
  Annual review : une ligne « Impôt estimé 2026 : entre X et Y », avec un lien vers la page Taxes ouverte sur la même
  année. Sans revenu saisi, elle invite à le compléter. Rien pour une année dont le site n'a pas les règles.
-->
<template>
  <p v-if="estimate" class="rounded-lg bg-accent-wash px-4 py-3 text-sm text-ink" data-testid="annual-taxes">
    <template v-if="estimate.income">
      <span class="font-semibold">{{ t('taxes.link.estimate', { year, range: euroRange(estimate.total) }) }}</span>
      {{ t('taxes.link.detail', { income: euros(estimate.income.tax), placements: euroRange(estimate.placements) }) }}
    </template>
    <template v-else>
      <span class="font-semibold">{{ t('taxes.link.placements', { year, range: euroRange(estimate.placements) }) }}</span>
      {{ t('taxes.link.missing') }}
    </template>
    {{ ' ' }}
    <router-link :to="{ path: '/charts/taxes', query: { year } }" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.taxes }}</router-link>
  </p>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTaxes } from '../../composables/useTaxes.js'
import { MENU_NAMES } from '../../i18n/menu.js'
import { euroRange, euros } from '../../lib/taxes/text.js'

const props = defineProps({ year: { type: String, required: true } })
const { t } = useI18n()
const { status, estimateOf, loadingPrices } = useTaxes()
const estimate = computed(() => (status.value === 'ready' && !loadingPrices.value ? estimateOf(props.year) : null))
</script>
