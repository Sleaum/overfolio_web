<!--
  Cadre commun des pages de la rubrique Macro : en-tête (nom du menu, titre, phrase d'introduction), choix de la
  période (5 ans, 10 ans, depuis 2000 : le même pour toutes les pages, lib/macroBoard.js), états de chargement et
  d'erreur, puis le contenu de la page, et en bas les sources (avec la date de leur dernière lecture) et les limites.

  Props :
  - menu : nom de l'entrée du menu (MENU_NAMES, en anglais) ; title, lead : textes traduits ;
  - state : état de useMacroSeries (status, message, sources, warning, reload) ;
  - limits : phrases traduites de la section « Limites » ;
  - spans : false pour une page sans courbe dans le temps (pas de choix de période).
-->
<template>
  <div>
    <header class="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div class="max-w-3xl">
        <p class="text-sm font-semibold text-ink-3">{{ MENU_NAMES.macroSection }} · {{ menu }}</p>
        <h1 class="mt-1 text-h2 text-ink">{{ title }}</h1>
        <p class="mt-3 text-lead text-ink-2">{{ lead }}</p>
      </div>
      <SegmentedControl v-if="spans" :model-value="span" :options="spanOptions" :label="t('macroBoard.span')" @update:model-value="setSpan" />
    </header>

    <div v-if="state.status === 'loading'" role="status" class="mt-8 flex h-72 items-center justify-center rounded-xl bg-wash text-ink-2 motion-safe:animate-pulse">
      {{ t('chartUi.loadingData') }}
    </div>

    <div v-else-if="state.status === 'error'" role="alert" class="mt-8 rounded-xl border border-danger-line bg-danger-wash p-5">
      <p class="font-semibold text-danger">{{ t('chartUi.loadErrorTitle') }}</p>
      <p class="mt-1 text-ink">{{ state.message }}</p>
      <AppButton class="mt-4" variant="secondary" size="sm" @click="state.reload()">{{ t('chartUi.retry') }}</AppButton>
    </div>

    <template v-else>
      <p v-if="state.warning" role="status" class="mt-6 rounded-lg border border-line bg-wash px-4 py-3 text-ink-2">{{ apiMessage(state.warning) }}</p>
      <slot />
    </template>

    <section class="mt-10 max-w-3xl text-ink-2" aria-labelledby="titre-sources">
      <h2 id="titre-sources" class="text-h3 text-ink">{{ t('macroBoard.sourcesTitle') }}</h2>
      <ul class="mt-3 space-y-1">
        <li v-for="source in sourceList" :key="source.code">
          <a :href="source.url" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ t(`macroBoard.sourceNames.${source.code}`) }}</a>
          <span v-if="source.updated"> · {{ t('macroBoard.readOn', { date: formatDateLong(source.updated) }) }}</span>
        </li>
      </ul>
      <ul v-if="limits.length" class="mt-4 list-disc space-y-1 pl-5">
        <li v-for="limit in limits" :key="limit">{{ limit }}</li>
      </ul>
    </section>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../ui/AppButton.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import { MENU_NAMES } from '../../i18n/menu.js'
import { apiMessage } from '../../lib/api.js'
import { formatDateLong } from '../../lib/format.js'
import { setSpan, span } from '../../lib/macroBoard.js'

const props = defineProps({
  menu: { type: String, required: true },
  title: { type: String, required: true },
  lead: { type: String, required: true },
  state: { type: Object, required: true },
  limits: { type: Array, default: () => [] },
  spans: { type: Boolean, default: true },
  sources: { type: Array, default: () => [] }, // codes des sources de la page, dans l'ordre (« bis », « oecd »)
})

const { t } = useI18n()

const spanOptions = computed(() => [
  { value: '5y', label: t('macroBoard.spans.5y') },
  { value: '10y', label: t('macroBoard.spans.10y') },
  { value: 'all', label: t('macroBoard.spans.all') },
])

// Sources de la page : adresse et date de lecture viennent du serveur avec les séries (backend/macro/sources.py)
const sourceList = computed(() =>
  props.sources.map((code) => ({ code, ...(props.state.sources?.[code] ?? {}) })).filter((source) => source.url),
)
</script>
