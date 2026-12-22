<!--
  En-tête commun à tous les cadres qui ont une vue Graphique et une vue Tableau : titre, phrase dessous, et le bouton
  Graphique / Tableau, **toujours en haut à droite du cadre**, quels que soient la longueur du titre et l'écran.
  - v-model:view : 'chart' ou 'table' ; `switchable` à false (rien à montrer) : pas de bouton ;
  - `switch-label` : nom du bouton pour les lecteurs d'écran ; `small` : phrase plus petite ;
  - slot `note` : phrase avec du contenu (sinon la propriété `note`) ;
  - slot `extra` : autre choix propre au graphique : à gauche du bouton sur grand écran, sous le titre sinon ;
  - slot `below` : réglages sur toute la largeur, en bas de l'en-tête.
-->
<template>
  <header
    class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b border-line px-4 py-4 sm:gap-x-6 sm:px-6"
    :class="$slots.extra ? 'lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:gap-x-3' : ''"
  >
    <h2 :id="titleId" class="col-start-1 row-start-1 self-center break-words text-h3 text-ink sm:self-start">{{ title }}</h2>
    <p v-if="note || $slots.note" class="col-span-2 row-start-2 mt-2 max-w-3xl text-ink-2 sm:col-span-1 sm:mt-1" :class="small ? 'text-sm' : ''">
      <slot name="note">{{ note }}</slot>
    </p>
    <div
      v-if="$slots.extra"
      class="col-span-2 row-start-3 mt-3 flex flex-wrap items-center gap-2 lg:col-span-1 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:self-start"
    >
      <slot name="extra" />
    </div>
    <SegmentedControl
      v-if="switchable"
      v-model="view"
      compact
      class="col-start-2 row-start-1 self-start justify-self-end sm:row-span-2"
      :class="$slots.extra ? 'lg:col-start-3' : ''"
      :options="options"
      :label="switchLabel || t('chartUi.display')"
      :data-testid="switchTestid"
    />
    <div v-if="$slots.below" class="col-span-full row-start-4 mt-3"><slot name="below" /></div>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import SegmentedControl from '../ui/SegmentedControl.vue'

const { t } = useI18n()

defineProps({
  title: { type: String, required: true },
  titleId: { type: String, required: true },
  note: { type: String, default: '' },
  small: { type: Boolean, default: false },
  switchable: { type: Boolean, default: true },
  switchLabel: { type: String, default: '' },
  switchTestid: { type: String, default: 'chart-view' },
})
const view = defineModel('view', { type: String, default: 'chart' })

const options = computed(() => [
  { value: 'chart', label: t('chartUi.chart') },
  { value: 'table', label: t('chartUi.table') },
])
</script>
