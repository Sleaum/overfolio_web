<!--
  Annual review : frais de tes placements dans l'année (lib/fees.js), d'après la colonne facultative Fees (frais
  annuels en % par an) de portfolio, de stock ou de history. Chiffres clés (frais de l'année, moyenne par mois, taux
  moyen pondéré, poste le plus lourd), puis le détail par ligne. Sans colonne Fees, une phrase dit comment l'ajouter.
  Props : `history` (avec les positions actuelles), `portfolio`, `dates` (relevés de la période, d'annualReview), `year`.
-->
<template>
  <KeyFigures v-if="fees" :title="t('annualFees.title', { year })" :lead="t('annualFees.lead')" :items="figures" title-id="titre-annee-frais" testid="annual-fees">
    <!-- Sur téléphone, sans la colonne du montant moyen : le tableau tient dans la largeur -->
    <div class="overflow-x-auto border-t border-line">
      <table class="w-full border-collapse text-sm" data-testid="annual-fees-lines">
        <caption class="sr-only">{{ t('annualFees.lines.title') }}</caption>
        <thead>
          <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
            <th scope="col" class="px-4 py-3 sm:px-6">{{ t('annualFees.lines.line') }}</th>
            <th scope="col" class="px-3 py-3 text-right">{{ t('annualFees.lines.rate') }}</th>
            <th scope="col" class="hidden px-3 py-3 text-right sm:table-cell">{{ t('annualFees.lines.average') }}</th>
            <th scope="col" class="px-4 py-3 text-right sm:px-6">{{ t('annualFees.lines.fees') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="line in lines" :key="line.key" class="border-b border-line last:border-b-0">
            <th scope="row" class="px-4 py-2.5 text-left font-medium text-ink sm:px-6">
              {{ line.name }}
              <span v-if="line.envelope" class="block text-xs font-normal text-ink-3">{{ line.envelope }}</span>
            </th>
            <td class="px-3 py-2.5 text-right tabular-nums text-ink-2">{{ line.rate === null ? '–' : percentPrecise(line.rate / 100) }}</td>
            <td class="hidden px-3 py-2.5 text-right tabular-nums text-ink-2 sm:table-cell">{{ formatAmount(line.average) }}</td>
            <td class="px-4 py-2.5 text-right font-semibold tabular-nums text-ink sm:px-6">{{ formatAmount(line.fees) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="border-t border-line px-4 py-3 text-xs text-ink-3 sm:px-6">{{ t('annualFees.hint') }}</p>
  </KeyFigures>

  <section v-else-if="ready" aria-labelledby="titre-annee-frais" class="rounded-xl border border-line bg-paper shadow-soft" data-testid="annual-fees-none">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-annee-frais" class="text-h3 text-ink">{{ t('annualFees.title', { year }) }}</h2>
    </div>
    <p v-if="hasColumn" class="px-4 py-5 text-ink-2 sm:px-6">{{ t('annualFees.noneThisYear', { year }) }}</p>
    <p v-else class="px-4 py-5 text-ink-2 sm:px-6">
      {{ t('annualFees.none') }}
      <router-link to="/googlesheet/tutorial" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.tutorial }}</router-link>
    </p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import KeyFigures from './KeyFigures.vue'
import { useTable } from '../composables/useTable.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { findColumn } from '../lib/aggregate.js'
import { feeRates, yearFees } from '../lib/fees.js'
import { formatAmount, percentPrecise } from '../lib/format.js'

const props = defineProps({
  history: { type: Object, required: true },
  portfolio: { type: Object, default: null },
  dates: { type: Array, required: true },
  year: { type: String, required: true },
})

const { t } = useI18n()

// stock : facultative (taux par instrument ou par ticker) ; on attend sa réponse, ou son absence, avant de conclure
const stock = useTable('stock')
const ready = computed(() => !stock.loading.value || Boolean(stock.data.value))
const rates = computed(() => feeRates(props.portfolio, stock.data.value))
const fees = computed(() => (ready.value ? yearFees(props.history, props.dates, rates.value) : null))
// Colonne Fees présente (même vide) : la phrase dit qu'aucune ligne n'a de frais, plutôt que d'inviter à l'ajouter
const hasColumn = computed(() => [props.portfolio, stock.data.value, props.history].some((table) => findColumn(table?.columns ?? [], ['Fees'])))

const figures = computed(() => {
  const f = fees.value
  if (!f) return []
  const top = f.lines[0]
  return [
    { key: 'total', label: t('annualFees.total'), value: formatAmount(f.total), hint: t('annualFees.totalHint', { count: f.lines.length }, f.lines.length) },
    { key: 'monthly', label: t('annualFees.monthly'), value: formatAmount(f.total / Math.max(1, f.years * 12)), hint: t('annualFees.monthlyHint') },
    {
      key: 'rate',
      label: t('annualFees.rate'),
      value: percentPrecise(f.weightedRate),
      hint: t('annualFees.rateHint', { amount: formatAmount(f.invested) }),
    },
    {
      key: 'top',
      label: t('annualFees.top'),
      value: top.name,
      hint: t('annualFees.topHint', { amount: formatAmount(top.fees), rate: percentPrecise(top.rate / 100) }),
    },
  ]
})

// Les 10 lignes aux plus gros frais, puis les autres ensemble
const SHOWN = 10
const lines = computed(() => {
  const list = fees.value?.lines ?? []
  const shown = list.slice(0, list.length > SHOWN + 1 ? SHOWN : SHOWN + 1).map((line) => ({ ...line, key: `${line.name}|${line.envelope}` }))
  const rest = list.slice(shown.length)
  if (rest.length) {
    shown.push({
      key: 'others',
      name: t('annualFees.lines.others', { count: rest.length }),
      envelope: '',
      rate: null,
      average: rest.reduce((sum, line) => sum + line.average, 0),
      fees: rest.reduce((sum, line) => sum + line.fees, 0),
    })
  }
  return shown
})
</script>
