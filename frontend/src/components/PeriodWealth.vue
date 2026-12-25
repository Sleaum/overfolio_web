<!--
  Annual review et Month review : le patrimoine d'un relevé à l'autre (wealth de periodReview, lib/annualReview.js). Net,
  dont financier et dont d'usage (résidence, voiture… : sous-types choisis sous le menu de Charts, lien vers
  #patrimoine-usage), puis brut, avec l'écart de chaque ligne. Sur téléphone, départ et arrivée passent sous le nom :
  l'écart reste à l'écran.
-->
<template>
  <section :aria-labelledby="titleId" class="rounded-xl border border-line bg-paper shadow-soft">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 :id="titleId" class="text-h3 text-ink">{{ title }}</h2>
      <p class="mt-1 text-sm text-ink-2">{{ lead }}</p>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-sm" :data-testid="testid">
        <caption class="sr-only">{{ title }}</caption>
        <thead>
          <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
            <th scope="col" class="px-4 py-3 sm:px-6"></th>
            <th scope="col" class="hidden px-3 py-3 text-right sm:table-cell">{{ formatDateLong(review.start.iso) }}</th>
            <th scope="col" class="hidden px-3 py-3 text-right sm:table-cell">{{ formatDateLong(review.end.iso) }}</th>
            <th scope="col" class="px-4 py-3 text-right sm:px-6">{{ t('annualReview.wealth.change') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.key" class="border-b border-line last:border-b-0" :data-testid="`${testid}-${row.key}`">
            <!-- Financier et usage : les deux parts du net, en retrait sous lui -->
            <th scope="row" class="py-2.5 pr-4 text-left font-medium text-ink" :class="row.part ? 'pl-8 sm:pl-10' : 'pl-4 sm:pl-6'">
              <span v-if="row.part" class="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" :class="row.swatch" aria-hidden="true"></span>{{ row.label }}
              <span class="block text-xs font-normal text-ink-3">{{ row.hint }}</span>
              <span class="block text-xs font-normal tabular-nums text-ink-2 sm:hidden">{{ formatAmount(row.start) }} → {{ formatAmount(row.end) }}</span>
            </th>
            <td class="hidden px-3 py-2.5 text-right tabular-nums text-ink sm:table-cell">{{ formatAmount(row.start) }}</td>
            <td class="hidden px-3 py-2.5 text-right tabular-nums text-ink sm:table-cell">{{ formatAmount(row.end) }}</td>
            <td class="whitespace-nowrap px-4 py-2.5 text-right tabular-nums sm:px-6" :class="row.end - row.start < 0 ? 'text-danger' : 'text-ink'">
              <span class="font-semibold">{{ formatAmountChange(row.end - row.start) }}</span>
              <span class="block text-xs">{{ row.start > 0 ? formatChange(row.end / row.start - 1) : '–' }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <!-- Ce qui compte comme usage : choisi sous le menu de Charts (même page), le même pour toutes les périodes -->
    <p v-if="hasUsageRows" class="border-t border-line px-4 py-3 text-sm text-ink-2 sm:px-6" :data-testid="`${testid}-note`">
      {{ t('annualReview.wealth.usageNote') }}
      {{ usageFound.length ? t('annualReview.wealth.usageChosen', { subtypes: usageFound.join(', ') }) : t('annualReview.wealth.usageNone') }}
      <router-link :to="{ query: route.query, hash: '#patrimoine-usage' }" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">
        {{ t('annualReview.wealth.usageLink') }}
      </router-link>
    </p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { formatAmount, formatAmountChange, formatChange, formatDateLong } from '../lib/format.js'
import { splitUsage, usageSubtypes } from '../lib/usageWealth.js'

const { t } = useI18n()
const route = useRoute()

const props = defineProps({
  review: { type: Object, required: true }, // bilan de la période (periodReview de lib/annualReview.js)
  portfolio: { type: Object, default: null }, // positions actuelles : sous-types d'usage à nommer
  title: { type: String, required: true },
  lead: { type: String, required: true },
  titleId: { type: String, required: true },
  testid: { type: String, required: true },
})

// Net, dont financier et dont d'usage (net moins financier : les deux parts du net), puis brut
const rows = computed(() => {
  const { start, end } = props.review.wealth
  const list = [
    { key: 'net', label: t('annualReview.wealth.net'), hint: t('annualReview.wealth.netHint'), start: props.review.start.value, end: props.review.end.value },
  ]
  if (start.financial !== null && end.financial !== null) {
    list.push(
      {
        key: 'financial',
        part: true,
        swatch: 'bg-accent',
        label: t('annualReview.wealth.financial'),
        hint: t('annualReview.wealth.financialHint'),
        start: start.financial,
        end: end.financial,
      },
      {
        key: 'usage',
        part: true,
        swatch: 'bg-usage',
        label: t('annualReview.wealth.usage'),
        hint: t('annualReview.wealth.usageHint'),
        start: start.net - start.financial,
        end: end.net - end.financial,
      },
    )
  }
  list.push({ key: 'gross', label: t('annualReview.wealth.gross'), hint: t('annualReview.wealth.grossHint'), start: start.gross, end: end.gross })
  return list
})
const hasUsageRows = computed(() => rows.value.some((row) => row.key === 'usage'))
// Sous-types d'usage présents dans tes positions actuelles, tels qu'écrits dans la feuille (pas toute la liste par défaut)
const usageFound = computed(() => splitUsage(props.portfolio, usageSubtypes.value, 'net')?.subtypes ?? [])
</script>
