<!--
  Month review : ce qui a changé dans le mois, du plus large au plus fin (`sides` de lib/monthReview.js) : patrimoine
  financier puis d'usage, leurs sous-types, et les tickers d'un sous-type une fois déplié. Montants nets au départ et à
  l'arrivée, effet des prix, autres mouvements, variation. Sur téléphone, départ et arrivée puis prix et mouvements
  passent sous le nom : deux colonnes, sans défilement. « Tout déplier » ouvre tous les sous-types.
-->
<template>
  <section aria-labelledby="titre-mois-lignes" class="rounded-xl border border-line bg-paper shadow-soft" data-testid="month-lines">
    <div class="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-line px-4 py-4 sm:px-6">
      <div class="min-w-0 max-w-2xl">
        <h2 id="titre-mois-lignes" class="text-h3 text-ink">{{ t('monthReview.lines.title') }}</h2>
        <p class="mt-1 text-sm text-ink-2">{{ t('monthReview.lines.lead') }}</p>
      </div>
      <button
        type="button"
        class="text-sm font-semibold text-accent underline underline-offset-4 hover:text-accent-hover"
        data-pdf-ignore
        data-testid="month-lines-all"
        @click="toggleAll"
      >
        {{ allOpen ? t('monthReview.lines.collapse') : t('monthReview.lines.expand') }}
      </button>
    </div>

    <table class="w-full border-collapse text-sm">
      <caption class="sr-only">{{ t('monthReview.lines.title') }}</caption>
      <thead>
        <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
          <th scope="col" class="px-4 py-3 sm:px-6">{{ t('monthReview.lines.name') }}</th>
          <th scope="col" class="hidden px-3 py-3 text-right sm:table-cell">{{ t('monthReview.lines.start') }}</th>
          <th scope="col" class="hidden px-3 py-3 text-right sm:table-cell">{{ t('monthReview.lines.end') }}</th>
          <th scope="col" class="hidden px-3 py-3 text-right md:table-cell">{{ t('monthReview.lines.price') }}</th>
          <th scope="col" class="hidden px-3 py-3 text-right md:table-cell">{{ t('monthReview.lines.moves') }}</th>
          <th scope="col" class="px-4 py-3 text-right sm:px-6">{{ t('monthReview.lines.change') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id" class="border-b border-line last:border-b-0" :class="ROW_COLORS[row.level]" :data-testid="`month-line-${row.level}`">
          <th scope="row" class="py-2.5 pr-3 text-left font-normal text-ink" :class="PADDINGS[row.level]">
            <button
              v-if="row.level === 'group'"
              type="button"
              class="-mx-1 flex max-w-full items-center gap-2 rounded px-1 text-left font-semibold hover:text-accent"
              :aria-expanded="opened.has(row.id)"
              @click="toggle(row.id)"
            >
              <svg
                viewBox="0 0 20 20"
                class="h-4 w-4 shrink-0 text-ink-3"
                :class="opened.has(row.id) ? 'rotate-90' : ''"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M8 5l5 5-5 5" />
              </svg>
              <span class="min-w-0 break-words">{{ row.label }}</span>
            </button>
            <template v-else>
              <span v-if="row.swatch" class="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-[-1px]" :class="row.swatch" aria-hidden="true"></span>
              <span class="break-words" :class="row.level === 'ticker' ? '' : 'font-bold'">{{ row.label }}</span>
              <span v-if="row.ticker" class="ml-2 font-mono text-xs text-ink-3">{{ row.ticker }}</span>
            </template>
            <span class="block text-xs text-ink-3 sm:hidden" :class="row.level === 'group' ? 'pl-6' : ''">{{ formatAmount(row.before) }} → {{ formatAmount(row.after) }}</span>
            <span v-if="row.gain !== null" class="block text-xs text-ink-3 md:hidden" :class="row.level === 'group' ? 'pl-6' : ''">
              {{ t('monthReview.lines.detail', { price: formatAmountChange(row.gain), moves: formatAmountChange(row.flow) }) }}
            </span>
          </th>
          <td class="hidden px-3 py-2.5 text-right tabular-nums text-ink-2 sm:table-cell">{{ formatAmount(row.before) }}</td>
          <td class="hidden px-3 py-2.5 text-right tabular-nums text-ink-2 sm:table-cell">{{ formatAmount(row.after) }}</td>
          <td class="hidden px-3 py-2.5 text-right tabular-nums md:table-cell" :class="row.gain < 0 ? 'text-danger' : 'text-ink-2'">
            {{ row.gain === null ? '–' : formatAmountChange(row.gain) }}
            <span v-if="row.price !== null" class="block text-xs">{{ formatChange(row.price) }}</span>
          </td>
          <td class="hidden px-3 py-2.5 text-right tabular-nums text-ink-2 md:table-cell">{{ formatAmountChange(row.flow) }}</td>
          <td class="whitespace-nowrap px-4 py-2.5 text-right tabular-nums sm:px-6" :class="row.change < 0 ? 'text-danger' : 'text-ink'">
            <span :class="row.level === 'ticker' ? '' : 'font-semibold'">{{ formatAmountChange(row.change) }}</span>
            <span class="block text-xs">{{ row.before > 0 ? formatChange(row.after / row.before - 1) : '–' }}</span>
          </td>
        </tr>
      </tbody>
    </table>
    <p class="border-t border-line px-4 py-3 text-xs text-ink-3 sm:px-6">{{ t('monthReview.lines.note') }}</p>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatAmount, formatAmountChange, formatChange } from '../lib/format.js'

const { t } = useI18n()

const props = defineProps({
  sides: { type: Array, required: true }, // lib/monthReview.js
})

const SWATCHES = { financial: 'bg-accent', usage: 'bg-usage', all: '' }
const ROW_COLORS = { side: 'bg-wash', group: '', ticker: '' }
const PADDINGS = { side: 'pl-4 sm:pl-6', group: 'pl-4 sm:pl-6', ticker: 'pl-10 sm:pl-14' }
const sideLabel = (key) => (key === 'all' ? t('monthReview.lines.total') : t(`annualReview.wealth.${key}`))

// Sous-types dépliés, gardés d'un mois à l'autre
const opened = ref(new Set())
const ids = computed(() => props.sides.flatMap((side) => side.groups.map((group) => `${side.key}|${group.key}`)))
const allOpen = computed(() => ids.value.length > 0 && ids.value.every((id) => opened.value.has(id)))
function toggle(id) {
  const next = new Set(opened.value)
  if (!next.delete(id)) next.add(id)
  opened.value = next
}
function toggleAll() {
  opened.value = allOpen.value ? new Set() : new Set(ids.value)
}

// Une ligne de tableau par côté, par sous-type, puis par ticker des sous-types dépliés
const rows = computed(() =>
  props.sides.flatMap((side) => [
    { ...side, id: side.key, level: 'side', label: sideLabel(side.key), swatch: SWATCHES[side.key] },
    ...side.groups.flatMap((group) => {
      const id = `${side.key}|${group.key}`
      return [
        { ...group, id, level: 'group' },
        ...(opened.value.has(id) ? group.tickers.map((item) => ({ ...item, id: `${id}|${item.key}`, level: 'ticker' })) : []),
      ]
    }),
  ]),
)
</script>
