<!--
  Deux répartitions côte à côte, ligne par ligne (Explore > Allocation > Compare) : ta part au-dessus, celle du
  portefeuille comparé dessous, même échelle, et l'écart en points à droite.
  `rows` : [{ key, label, yours, theirs }] (fractions) ; `theirName` : nom du portefeuille comparé.
-->
<template>
  <div>
    <p class="flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-2" aria-hidden="true">
      <span class="inline-flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-sm bg-accent"></span>{{ t('comparePage.you') }}</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-2.5 w-2.5 rounded-sm bg-ink-3"></span>{{ theirName }}</span>
    </p>
    <table class="mt-2 w-full table-fixed text-sm">
      <thead class="text-xs text-ink-3">
        <tr>
          <th scope="col" class="w-[34%]"><span class="sr-only">{{ rowName }}</span></th>
          <th scope="col"><span class="sr-only">{{ t('comparePage.against', { name: theirName }) }}</span></th>
          <th scope="col" class="w-20 pb-1 text-right font-semibold">{{ t('comparePage.difference') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.key" class="border-t border-line">
          <th scope="row" class="py-2 pr-3 text-left font-normal text-ink">{{ row.label }}</th>
          <td class="py-2">
            <span v-for="side in SIDES" :key="side.key" class="flex items-center gap-2">
              <span class="sr-only">{{ side.key === 'yours' ? t('comparePage.you') : theirName }}</span>
              <span v-if="row[side.key] > 0" class="block h-2.5 min-w-[2px] rounded-r" :class="side.fill" :style="{ width: `${(row[side.key] / scale) * 70}%` }" aria-hidden="true"></span>
              <span class="text-xs tabular-nums text-ink-2">{{ percent(row[side.key]) }}</span>
            </span>
          </td>
          <td class="whitespace-nowrap py-2 pl-3 text-right tabular-nums text-ink">{{ points(row) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatDecimal, percent } from '../../lib/format.js'

const props = defineProps({
  rows: { type: Array, required: true },
  rowName: { type: String, required: true },
  theirName: { type: String, required: true },
})
const { t } = useI18n()

const SIDES = [
  { key: 'yours', fill: 'bg-accent' },
  { key: 'theirs', fill: 'bg-ink-3' },
]
const scale = computed(() => Math.max(...props.rows.flatMap((row) => [row.yours, row.theirs]), 0.01))

/** Ta part moins la sienne, en points : « +12 pts », « 0 pt » sous un dixième de point. */
function points({ yours, theirs }) {
  const gap = Math.round((yours - theirs) * 1000) / 10
  const sign = gap > 0 ? '+' : gap < 0 ? '−' : ''
  return t('comparePage.points', { value: `${sign}${formatDecimal(Math.abs(gap))}` })
}
</script>
