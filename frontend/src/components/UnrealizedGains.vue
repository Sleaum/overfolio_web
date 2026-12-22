<!--
  Envelopes : plus-values latentes (lib/unrealized.js), d'après la colonne facultative Invested de portfolio. Le total en
  tête, puis un tableau par enveloppe et un tableau par ligne (montant investi, valeur, plus-value en montant et en %).
  Dans une autre devise que celle de la feuille, une phrase dit que le change depuis l'achat n'est pas compté.
  Sur la valeur de tes actifs, sans les dettes ; montants masqués par Privacy (lib/format.js). Sans colonne Invested,
  une phrase dit comment l'ajouter (page Tutorial).
-->
<template>
  <section id="plus-values" aria-labelledby="titre-plus-values" class="scroll-mt-24 rounded-xl border border-line bg-paper shadow-soft" data-testid="unrealized-gains">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-plus-values" class="text-h3 text-ink">{{ t('unrealized.title') }}</h2>
      <p class="mt-1 text-sm text-ink-2">{{ t('unrealized.lead') }}</p>
    </div>

    <p v-if="!gains" class="px-4 py-5 text-ink-2 sm:px-6">
      {{ t('unrealized.none') }}
      <router-link to="/googlesheet/tutorial" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.tutorial }}</router-link>
    </p>

    <template v-else>
      <p class="px-4 pt-5 text-ink sm:px-6" data-testid="unrealized-total">
        <i18n-t keypath="unrealized.total" tag="span" scope="global">
          <template #gain><span class="font-bold tabular-nums" :class="gains.total.gain < 0 ? 'text-danger' : ''">{{ formatAmountChange(gains.total.gain) }}</span></template>
          <template #pct>{{ formatChange(gains.total.pct) }}</template>
          <template #invested>{{ formatAmount(gains.total.invested) }}</template>
        </i18n-t>
        <span class="block text-sm text-ink-3">{{ t('unrealized.coverage', { share: percent(gains.coverage) }) }}</span>
        <span v-if="converted" class="block text-sm text-ink-3" data-testid="unrealized-converted">{{ t('unrealized.converted', converted) }}</span>
      </p>
      <!-- min-w-0 : sans lui, un tableau large élargit sa case de grille au lieu de défiler (page plus large que le téléphone) -->
      <div class="grid gap-6 p-4 sm:p-6">
        <div class="min-w-0">
          <h3 class="mb-2 text-sm font-semibold text-ink">{{ t('unrealized.byEnvelope') }}</h3>
          <DataTableView :columns="envelopeTable.columns" :rows="envelopeTable.rows" :numeric="envelopeTable.numeric" :caption="t('unrealized.byEnvelope')" />
        </div>
        <div class="min-w-0">
          <h3 class="mb-2 text-sm font-semibold text-ink">{{ t('unrealized.byLine') }}</h3>
          <DataTableView :columns="lineTable.columns" :rows="lineTable.rows" :numeric="lineTable.numeric" :caption="t('unrealized.byLine')" />
        </div>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import DataTableView from './charts/DataTableView.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { envelopeLabel } from '../lib/charts/envelopes.js'
import { formatAmount, formatAmountChange, formatChange, percent } from '../lib/format.js'
import { unrealizedGains } from '../lib/unrealized.js'

const { t } = useI18n()

const props = defineProps({
  portfolio: { type: Object, default: null }, // table portfolio (montants bruts : la plus-value porte sur les actifs)
})

const gains = computed(() => unrealizedGains(props.portfolio))
// Montants convertis dans une autre devise d'affichage : le montant investi l'est au taux des positions, pas de l'achat
const converted = computed(() => {
  const { currency: from, display_currency: to } = props.portfolio ?? {}
  return from && to && from !== to ? { from, to } : null
})
const amounts = (item) => [formatAmount(item.invested), formatAmount(item.value), formatAmountChange(item.gain), formatChange(item.pct)]
const heads = () => [t('unrealized.invested'), t('unrealized.value'), t('unrealized.gain'), t('unrealized.pct')]

const envelopeTable = computed(() => ({
  columns: [t('charts.envelopes.envelope'), ...heads()],
  numeric: [false, true, true, true, true],
  rows: (gains.value?.envelopes ?? []).map((group) => [group.name || t('unrealized.noEnvelope'), ...amounts(group)]),
}))
const lineTable = computed(() => ({
  columns: [t('unrealized.line'), ...heads()],
  numeric: [false, true, true, true, true],
  rows: (gains.value?.lines ?? []).map((line) => [line.envelope ? `${line.name} (${envelopeLabel(line.envelope)})` : line.name, ...amounts(line)]),
}))
</script>
