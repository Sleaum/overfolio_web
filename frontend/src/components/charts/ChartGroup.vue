<!--
  Liste de cartes de graphiques pour une page qui en réunit plusieurs (Portfolio Flow, Enveloppes, Volatilité).
  Chaque table n'est chargée qu'une fois pour toute la page. `transform` (facultatif) modifie une table avant qu'elle
  n'arrive aux graphiques, par exemple pour ne garder qu'une année.
  Avec plusieurs graphiques, les notes communes (nature des montants, mois recopié, conversion) et la date de
  synchronisation de chaque table sont écrites une seule fois, au-dessus des cartes, au lieu de se répéter sous chacune.
  Expose `tables` (les tables chargées) et `tableOf(nom)` pour la page qui l'utilise. Un emplacement « after-<slug> »
  suit chaque carte : la page peut y ajouter un bloc à elle (Flow : détail de tes crédits sous « Tes crédits »).
-->
<template>
  <div class="space-y-8">
    <div v-if="shared && (pageNotes.length || syncedTables.length)" class="space-y-1 text-sm" data-testid="group-notes">
      <p v-if="pageNotes.length" class="text-ink-2">{{ pageNotes.join(' ') }}</p>
      <p class="flex flex-wrap gap-x-3 gap-y-1">
        <TableSyncLabel v-for="item in syncedTables" :key="item.name" :table="item.name" :data="item.data" />
      </p>
    </div>
    <template v-for="card in cards" :key="card.spec.slug">
      <ChartCard :spec="card.spec" :data="card.data" :error="card.error" :reload="card.reload" :shared="shared" />
      <!-- Emplacement après une carte (« after-<slug> ») : Flow y met le détail de tes crédits -->
      <slot :name="`after-${card.spec.slug}`" />
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useTable } from '../../composables/useTable.js'
import ChartCard from './ChartCard.vue'
import TableSyncLabel from './TableSyncLabel.vue'
import { sharedNotes } from '../../lib/amounts.js'
import { isSlugVisible } from '../../lib/hiddenCharts.js'

const props = defineProps({
  charts: { type: Array, required: true },
  transform: { type: Function, default: null }, // (table, spec) -> table
})

// Une seule requête par table, même si plusieurs graphiques la lisent (history avec le mois prochain à part)
const tableKey = (spec) => [spec.table, spec.projection && 'projection'].filter(Boolean).join('+')
const tables = Object.fromEntries(
  [...new Map(props.charts.map((spec) => [tableKey(spec), spec])).entries()].map(([key, spec]) => [
    key,
    useTable(spec.table, { projection: Boolean(spec.projection) }),
  ]),
)

/** Table `name` chargée pour ces graphiques (la première, s'il y en a plusieurs versions). */
const tableOf = (name) => Object.entries(tables).find(([key]) => key.split('+')[0] === name)?.[1] ?? null

const cards = computed(() =>
  props.charts
    .filter((spec) => !spec.hidden?.()) // graphique qui ne s'affiche que dans un mode (ex. « Tes dettes » en Brut)
    .filter((spec) => isSlugVisible(spec.slug)) // masqué pour tous par le propriétaire (rubrique Visibility)
    .map((spec) => {
      const table = tables[tableKey(spec)]
      const data = table.data.value
      return {
        spec,
        data: data && props.transform ? props.transform(data, spec) : data,
        error: table.error.value,
        reload: table.reload,
      }
    }),
)

// Notes une fois pour la page, seulement s'il y a plusieurs graphiques (un seul : la carte les garde)
const shared = computed(() => cards.value.length > 1)
const pageNotes = computed(() => (shared.value ? sharedNotes(cards.value) : []))
// Une date de synchronisation par table lue (history et inout sur Flow), dans l'ordre des graphiques
const syncedTables = computed(() => {
  const seen = new Map()
  for (const card of cards.value) if (card.data && !seen.has(card.spec.table)) seen.set(card.spec.table, card.data)
  return [...seen].map(([name, data]) => ({ name, data }))
})

defineExpose({ tables, tableOf })
</script>
