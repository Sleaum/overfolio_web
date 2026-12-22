<!--
  Carte d'un graphique déjà calculé par sa page (page Performance) : titre, phrase sous le titre, bascule
  Graphique | Tableau, graphique ou tableau, note. Même allure que ChartCard.vue, mais sans chargement de table :
  la page lit ses tables une fois et passe à chaque carte { option, table, note, height }. Contenu facultatif (slot) :
  réglages du graphique, posés au-dessus (page Performance : choix des ETF de comparaison).
-->
<template>
  <section class="rounded-xl border border-line bg-paper shadow-soft" :aria-labelledby="titleId" :data-testid="testid || undefined">
    <ChartHeader
      v-model:view="view"
      :title-id="titleId"
      :title="title"
      :note="subtitle"
    />

    <div class="p-4 sm:p-6">
      <!-- Réglages propres au graphique (ETF de comparaison), au-dessus du graphique comme du tableau -->
      <div v-if="$slots.default" class="mb-4"><slot /></div>
      <p v-if="!chart" class="rounded-lg border border-line bg-wash p-4 text-ink-2">{{ empty }}</p>
      <DataTableView
        v-else-if="view === 'table'"
        :columns="chart.table.columns"
        :rows="chart.table.rows"
        :numeric="chart.table.numeric"
        :caption="t('chartUi.tableVersion', { title })"
      />
      <BaseChart v-else :option="chart.option" :height="chart.height || height" :min-width="minWidth" :label="summary || title" />
      <p v-if="chart?.note" class="mt-4 text-sm text-ink-2">{{ chart.note }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from './BaseChart.vue'
import ChartHeader from './ChartHeader.vue'
import DataTableView from './DataTableView.vue'

const { t } = useI18n()

const props = defineProps({
  id: { type: String, required: true }, // unique dans la page : sert à l'identifiant du titre
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  summary: { type: String, default: '' }, // phrase lue par les lecteurs d'écran à la place du graphique
  chart: { type: Object, default: null }, // { option, table: { columns, rows, numeric }, note?, height? } ; null : `empty`
  empty: { type: String, default: '' }, // texte à la place du graphique quand `chart` est null
  height: { type: Number, default: 320 },
  minWidth: { type: Number, default: 0 },
  testid: { type: String, default: '' },
})

const view = ref('chart')
const titleId = computed(() => `carte-${props.id}`)
</script>
