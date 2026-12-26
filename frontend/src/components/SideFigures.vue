<!--
  Menu de Charts, sur grand écran : les chiffres clés de la page ouverte (lib/sideFigures.js), une ligne par chiffre ;
  l'explication est au survol. Montants déjà écrits par lib/format.js (masqués par Privacy). Hors du PDF : la page les
  y montre elle-même.
-->
<template>
  <section v-if="sideFigures" class="mt-6 hidden lg:block lg:px-3" aria-labelledby="titre-chiffres-menu" data-testid="side-figures" data-pdf-ignore>
    <h2 id="titre-chiffres-menu" class="text-xs font-semibold uppercase tracking-wide text-ink-3">
      {{ t('sideFigures.title') }}<template v-if="sideFigures.period"> · {{ sideFigures.period }}</template>
    </h2>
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
  </section>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { sideFigures } from '../lib/sideFigures.js'

const { t } = useI18n()
</script>
