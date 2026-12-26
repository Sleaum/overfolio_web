<!--
  Menu de Charts, sur grand écran : les chiffres clés de la page ouverte (lib/sideFigures.js), une ligne par chiffre ;
  l'explication est au survol. Se replie comme « Financier ou usage », et le reste d'une page à l'autre. Montants déjà écrits par lib/format.js (masqués par Privacy). Hors du PDF : la page les
  y montre elle-même.
-->
<template>
  <details v-if="sideFigures" class="mt-6 hidden lg:block lg:px-3" :open="open" data-testid="side-figures" data-pdf-ignore @toggle="onToggle">
    <summary class="cursor-pointer select-none text-xs font-semibold uppercase tracking-wide text-ink-3 hover:text-ink">
      {{ t('sideFigures.title') }}<template v-if="sideFigures.period"> · {{ sideFigures.period }}</template>
    </summary>
    <dl class="mt-2 text-sm">
      <template v-for="row in sideFigures.rows" :key="row.key">
        <div v-if="row.heading" class="mt-2 border-t border-line pt-2 font-semibold text-ink">
          <dt>{{ row.heading }}</dt>
        </div>
        <div v-else class="flex flex-wrap items-baseline justify-between gap-x-2 py-1" :title="row.hint || undefined" :data-testid="`side-${row.key}`">
          <dt class="text-ink-2" :class="row.sub ? 'pl-3 text-xs' : ''">{{ row.label }}</dt>
          <dd class="ml-auto whitespace-nowrap text-right font-semibold tabular-nums" :class="[row.negative ? 'text-danger' : 'text-ink', row.sub ? 'text-xs' : '']">
            {{ row.value }}
          </dd>
        </div>
      </template>
    </dl>
    <p v-if="sideFigures.note" class="mt-1 text-xs text-ink-3">{{ sideFigures.note }}</p>
  </details>
</template>

<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { readPreference, writePreference } from '../lib/preferences.js'
import { sideFigures } from '../lib/sideFigures.js'

const { t } = useI18n()

const open = ref(readPreference('sideFigures') !== 'closed')
function onToggle(event) {
  open.value = event.target.open
  writePreference('sideFigures', open.value ? null : 'closed')
}
</script>
