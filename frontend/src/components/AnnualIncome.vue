<!--
  Annual review : revenus de tes placements dans l'année (lib/income.js), d'après l'onglet facultatif `income` de la
  feuille (une ligne par revenu reçu : date, type, montant ; instrument et enveloppe au besoin).
  Chiffres clés (total et écart sur l'année d'avant, moyenne par mois, premier type, rendement en revenus), puis les
  revenus mois par mois (lib/charts/income.js), par type et par source. Sans l'onglet, une phrase dit comment l'ajouter.
  Props : `year` (« 2025 »), `months` (mois couverts : 12, ou ceux déjà écoulés d'une année en cours), `base` (patrimoine
  de départ pour le rendement) et `baseKind` ('financial' ou 'gross'), `baseDate` (date de ce patrimoine).
-->
<template>
  <KeyFigures v-if="income" :title="t('annualIncome.title', { year })" :lead="t('annualIncome.lead')" :items="figures" title-id="titre-annee-revenus" testid="annual-income">
    <!-- Graphique masquable pour tous par le propriétaire (rubrique Visibility) : les chiffres et les tableaux restent -->
    <div v-if="isChartVisible('annual-review-income')" class="border-t border-line px-4 py-4 sm:px-6">
      <h3 class="font-semibold text-ink">{{ t('annualIncome.months') }}</h3>
      <BaseChart class="mt-3" :option="chartOption" :height="260" :phone="INCOME_PHONE" :label="t('annualIncome.chartLabel', { year })" />
    </div>

    <div class="grid gap-x-8 gap-y-6 border-t border-line px-4 py-4 sm:px-6 lg:grid-cols-2">
      <!-- Par type : l'année et celle d'avant -->
      <div class="min-w-0">
        <h3 class="font-semibold text-ink">{{ t('annualIncome.byKind.title') }}</h3>
        <table class="mt-2 w-full border-collapse text-sm" data-testid="annual-income-kinds">
          <caption class="sr-only">{{ t('annualIncome.byKind.title') }}</caption>
          <thead>
            <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
              <th scope="col" class="py-2 pr-3">{{ t('annualIncome.byKind.kind') }}</th>
              <th scope="col" class="px-3 py-2 text-right">{{ year }}</th>
              <th v-if="income.previous !== null" scope="col" class="px-3 py-2 text-right">{{ Number(year) - 1 }}</th>
              <th scope="col" class="py-2 pl-3 text-right">{{ t('annualIncome.byKind.share') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in income.kinds" :key="item.kind" class="border-b border-line last:border-b-0">
              <th scope="row" class="py-2 pr-3 text-left font-medium text-ink">
                <span class="flex items-center gap-2">
                  <span class="h-2.5 w-2.5 shrink-0 rounded-sm" :class="{ 'border border-line-strong': !swatches[item.kind] }" :style="{ background: swatches[item.kind] }" aria-hidden="true"></span>
                  {{ t(`annualIncome.kinds.${item.kind}`) }}
                </span>
              </th>
              <td class="px-3 py-2 text-right tabular-nums text-ink">{{ formatAmount(item.amount) }}</td>
              <td v-if="income.previous !== null" class="px-3 py-2 text-right tabular-nums text-ink-2">{{ formatAmount(item.previous) }}</td>
              <td class="py-2 pl-3 text-right tabular-nums text-ink-2">{{ percent(item.share) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Par source : les plus grosses, puis le reste ensemble -->
      <div class="min-w-0">
        <h3 class="font-semibold text-ink">{{ t('annualIncome.bySource.title') }}</h3>
        <ul class="mt-2 text-sm" data-testid="annual-income-sources">
          <li v-for="source in sources" :key="source.key" class="border-b border-line py-2 last:border-b-0">
            <p class="flex items-baseline justify-between gap-3">
              <span class="min-w-0 truncate text-ink">{{ source.name }}</span>
              <span class="shrink-0 tabular-nums text-ink">{{ formatAmount(source.amount) }} <span class="text-ink-3">· {{ percent(source.share) }}</span></span>
            </p>
            <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-wash" aria-hidden="true">
              <div class="h-full rounded-full bg-accent" :style="{ width: `${Math.max(2, source.share * 100).toFixed(1)}%` }"></div>
            </div>
          </li>
        </ul>
      </div>
    </div>
    <p class="border-t border-line px-4 py-3 text-xs text-ink-3 sm:px-6">{{ t('annualIncome.hint') }}</p>
  </KeyFigures>

  <section v-else-if="ready" aria-labelledby="titre-annee-revenus" class="rounded-xl border border-line bg-paper shadow-soft" data-testid="annual-income-none">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-annee-revenus" class="text-h3 text-ink">{{ t('annualIncome.title', { year }) }}</h2>
    </div>
    <p v-if="entries.length" class="px-4 py-5 text-ink-2 sm:px-6">{{ t('annualIncome.noneThisYear', { year }) }}</p>
    <p v-else class="px-4 py-5 text-ink-2 sm:px-6">
      {{ t('annualIncome.none') }}
      <router-link to="/googlesheet/tutorial" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.tutorial }}</router-link>
    </p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from './charts/BaseChart.vue'
import KeyFigures from './KeyFigures.vue'
import { useTable } from '../composables/useTable.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { INCOME_PHONE, incomeColors, incomeKindsOf, incomeMonthsOption } from '../lib/charts/income.js'
import { formatAmount, formatChange, formatDateLong, percent, percentPrecise } from '../lib/format.js'
import { isChartVisible } from '../lib/hiddenCharts.js'
import { readIncome, yearIncome } from '../lib/income.js'
import { seriesColor } from '../lib/palette.js'

const props = defineProps({
  year: { type: String, required: true },
  months: { type: Number, default: 12 },
  base: { type: Number, default: null },
  baseKind: { type: String, default: 'financial' },
  baseDate: { type: String, default: '' },
})

const { t } = useI18n()

// Onglet facultatif : absent (pas encore synchronisé), la section invite à l'ajouter ; rien tant qu'il se charge
const table = useTable('income')
const ready = computed(() => !table.loading.value || Boolean(table.data.value))
const entries = computed(() => (table.data.value ? readIncome(table.data.value) : []))
const income = computed(() => yearIncome(entries.value, props.year, props.base))

const chartOption = computed(() => incomeMonthsOption(income.value))
// Pastilles du tableau par type : les couleurs du graphique, dans le mode actif (un type de l'an dernier seulement, absent
// du graphique, a une pastille vide)
const swatches = computed(() =>
  Object.fromEntries(Object.entries(income.value ? incomeColors(incomeKindsOf(income.value)) : {}).map(([kind, color]) => [kind, seriesColor(color)])),
)

const figures = computed(() => {
  const r = income.value
  if (!r) return []
  const items = [
    {
      key: 'total',
      label: t('annualIncome.total'),
      value: formatAmount(r.total),
      hint:
        r.previous !== null && r.previous > 0
          ? t('annualIncome.totalHintPrevious', { change: formatChange(r.total / r.previous - 1), year: Number(props.year) - 1, amount: formatAmount(r.previous) })
          : t('annualIncome.totalHintCount', { count: r.count }, r.count),
    },
    {
      key: 'monthly',
      label: t('annualIncome.monthly'),
      value: formatAmount(r.total / Math.max(1, props.months)),
      hint: t('annualIncome.monthlyHint', { count: props.months }, props.months),
    },
  ]
  const top = [...r.kinds].sort((a, b) => b.amount - a.amount)[0]
  if (top && top.amount > 0) {
    items.push({ key: 'kind', label: t('annualIncome.topKind'), value: t(`annualIncome.kinds.${top.kind}`), hint: t('annualIncome.topKindHint', { pct: percent(top.share) }) })
  }
  if (r.yield !== null) {
    items.push({
      key: 'yield',
      label: t('annualIncome.yield'),
      value: percentPrecise(r.yield),
      hint: t(props.baseKind === 'gross' ? 'annualIncome.yieldHintGross' : 'annualIncome.yieldHint', { date: formatDateLong(props.baseDate) }),
    })
  }
  return items
})

// Les 7 plus grosses sources, puis les autres ensemble ; une source sans nom : « Non renseigné »
const SHOWN = 7
const sources = computed(() => {
  const list = income.value?.sources ?? []
  const shown = list.slice(0, list.length > SHOWN + 1 ? SHOWN : SHOWN + 1).map((source) => ({ ...source, key: `s-${source.name}`, name: source.name || t('data.unknown') }))
  const rest = list.slice(shown.length)
  if (rest.length) {
    shown.push({
      key: 'others',
      name: t('annualIncome.bySource.others', { count: rest.length }),
      amount: rest.reduce((sum, source) => sum + source.amount, 0),
      share: rest.reduce((sum, source) => sum + source.share, 0),
    })
  }
  return shown
})
</script>
