<!--
  Ta répartition d'aujourd'hui, montrée de la même façon partout : l'anneau de Portfolio Snapshot (total au centre,
  couleurs des types d'actifs, infobulle détaillée ; lib/charts/assetDonut.js) et, à côté, les montants par part du
  plus gros au plus petit.
  Utilisé par Snapshot (« Ton patrimoine »), Explore > Allocation > Compare (ta répartition face aux modèles, liste sous l'anneau :
  `stacked`) et Plan > Your plan (aujourd'hui et ta cible côte à côte, sans liste : le tableau des écarts la donne).
  `parts` : [{ name, value, share, color, slot, hint? }] (assetParts de lib/charts/assetDonut.js, les sous-types de
  Snapshot : subAssetRing de lib/snapshot.js, ou les catégories de ta cible) ; `hint` s'écrit en petit sous le nom ;
  l'anneau suit `slot`, la liste va du plus gros au plus petit. `details` : détail de l'infobulle (lib/snapshot.js).
-->
<template>
  <div class="grid items-center gap-8" :class="{ 'md:grid-cols-[minmax(0,1fr)_minmax(0,320px)]': chart && list && !stacked }">
    <BaseChart v-if="chart" :option="option" :height="height" :label="summary" />
    <ul v-if="list" class="divide-y divide-line" :aria-label="listLabel || t('assetRing.amountsByType')" data-testid="asset-ring-list">
      <li v-for="item in legend" :key="item.name" class="flex items-center gap-3 py-2.5">
        <span class="h-3 w-3 shrink-0 rounded-[3px]" :style="{ backgroundColor: seriesColor(item.color) }" aria-hidden="true"></span>
        <span class="min-w-0 flex-1 text-ink">
          {{ item.name }}
          <span v-if="item.hint" class="block text-xs text-ink-3">{{ item.hint }}</span>
        </span>
        <span class="shrink-0 text-right">
          <span class="block whitespace-nowrap font-semibold tabular-nums text-ink">{{ item.amount }}</span>
          <span class="block whitespace-nowrap text-sm tabular-nums text-ink-2">{{ item.share }}</span>
        </span>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from './charts/BaseChart.vue'
import { donutOption, ringLegend } from '../lib/charts/assetDonut.js'
import { formatAmount } from '../lib/format.js'
import { seriesColor } from '../lib/palette.js'

const props = defineProps({
  parts: { type: Array, required: true },
  total: { type: Number, required: true },
  // Sous le total, au centre de l'anneau (« Patrimoine net », « Aujourd'hui », « Cible 2040 »)
  caption: { type: String, required: true },
  details: { type: Object, default: null },
  height: { type: Number, default: 420 },
  // L'anneau peut être masqué (rubrique Visibility) : la liste reste
  chart: { type: Boolean, default: true },
  list: { type: Boolean, default: true },
  // Liste sous l'anneau plutôt qu'à côté (colonne étroite)
  stacked: { type: Boolean, default: false },
  listLabel: { type: String, default: '' },
})

const { t } = useI18n()

const legend = computed(() => ringLegend(props.parts))
const option = computed(() => donutOption(props.parts, props.total, props.caption, undefined, props.details))
// Texte de l'anneau pour les lecteurs d'écran : total, nombre de parts, la plus grosse
const summary = computed(() =>
  legend.value.length
    ? t('assetRing.a11y', {
        caption: props.caption,
        total: formatAmount(props.total),
        count: legend.value.length,
        biggest: legend.value[0].name,
        share: legend.value[0].share,
      })
    : props.caption,
)
</script>
