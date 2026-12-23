<!--
  Sous un graphique : du premier au dernier mois, une ligne par série (« Patrimoine par devise » : devises, puis actifs).
  `recap` : { title, columns: [nom, étendue, variation], rows: [{ name, color, dash, from, to, change }] } ; `dash` vide :
  une barre (pastille carrée), sinon une courbe (trait).
-->
<template>
  <table class="w-full text-sm" data-testid="chart-recap">
    <caption class="pb-1 text-left text-ink-3">{{ recap.title }}</caption>
    <thead class="sr-only">
      <tr>
        <th v-for="column in recap.columns" :key="column" scope="col">{{ column }}</th>
      </tr>
    </thead>
    <tbody class="divide-y divide-line border-t border-line">
      <tr v-for="row in recap.rows" :key="row.name">
        <th scope="row" class="py-2 pr-3 text-left font-normal text-ink">
          <span class="flex items-center gap-2">
            <span
              class="shrink-0"
              :class="row.dash ? 'h-[3px] w-3.5 rounded-full' : 'h-2.5 w-2.5 rounded-sm'"
              :style="{ backgroundColor: seriesColor(row.color) }"
              aria-hidden="true"
            ></span>
            {{ row.name }}
          </span>
        </th>
        <td class="py-2 text-right tabular-nums text-ink-2">
          <span class="whitespace-nowrap">{{ row.from }} →</span> <span class="whitespace-nowrap">{{ row.to }}</span>
        </td>
        <td class="whitespace-nowrap py-2 pl-3 text-right font-semibold tabular-nums text-ink">{{ row.change }}</td>
      </tr>
    </tbody>
  </table>
</template>

<script setup>
import { seriesColor } from '../../lib/palette.js'

defineProps({
  recap: { type: Object, required: true },
})
</script>
