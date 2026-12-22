<!--
  Carte d'un graphique de la rubrique Macro : titre, phrase d'explication, bouton Graphique | Tableau, puis les courbes
  d'un indicateur, une par zone (lib/charts/macroBoard.js). Masquable pour tous par le propriétaire (rubrique
  Visibility : `id`, catalogue lib/chartCatalog.js) : masquée, toute la carte disparaît.

  Props :
  - id : identifiant de visibilité (« macro-rates-policy ») ;
  - title, note : textes déjà traduits ;
  - lines : [{ zone, name, points: [[période, valeur]] }] ; une zone sans valeur n'y est pas ;
  - freq : 'M' | 'Q' | 'A' ; zero : trait à 0 ; reference : { value, label }, repère en pointillés (cible de 2 %) ;
  - unit : 'percent' (un taux), 'points' (un écart : pente de la courbe, règle de Sahm) ou 'index' (indice centré sur 100) ;
  - missing : zones sans valeur, nommées sous le graphique (« Pas de valeur pour : Thaïlande »).
  Slot `after` : un repère sous le graphique (lecture, seuil).
-->
<template>
  <section v-if="isChartVisible(id)" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" :aria-labelledby="`titre-${id}`">
    <ChartHeader
      v-model:view="view"
      :title-id="`titre-${id}`"
      :title="title"
      :note="note"
      :switch-label="t('chartUi.displayOf', { title })"
      :switchable="Boolean(lines.length)"
    />
    <div class="p-4 sm:p-6">
      <p v-if="!lines.length" class="rounded-lg bg-wash px-4 py-6 text-center text-ink-2">{{ t('macroBoard.noValues') }}</p>
      <template v-else>
        <DataTableView v-if="view === 'table'" :columns="table.columns" :rows="table.rows" :numeric="table.numeric" :caption="title" />
        <BaseChart v-else :option="option" :height="340" :min-width="480" :label="title" />
        <p v-if="missing.length" class="mt-3 text-sm text-ink-3">{{ t('macroBoard.missingZones', { zones: missing.join(', ') }) }}</p>
        <slot name="after" />
      </template>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../charts/BaseChart.vue'
import ChartHeader from '../charts/ChartHeader.vue'
import DataTableView from '../charts/DataTableView.vue'
import { zoneLinesOption, zoneLinesTable } from '../../lib/charts/macroBoard.js'
import { isChartVisible } from '../../lib/hiddenCharts.js'

const props = defineProps({
  id: { type: String, required: true },
  title: { type: String, required: true },
  note: { type: String, default: '' },
  lines: { type: Array, required: true },
  freq: { type: String, default: 'M' },
  zero: { type: Boolean, default: false },
  reference: { type: Object, default: null },
  unit: { type: String, default: 'percent' },
  missing: { type: Array, default: () => [] },
})

const { t } = useI18n()

const view = ref('chart')
const option = computed(() => zoneLinesOption(props.lines, { freq: props.freq, zero: props.zero, reference: props.reference, unit: props.unit }))
const table = computed(() => zoneLinesTable(props.lines, { freq: props.freq, periodTitle: t('macroBoard.period'), unit: props.unit }))
</script>
