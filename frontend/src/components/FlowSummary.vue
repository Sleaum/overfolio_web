<!--
  Flow, en tête de page : chiffres clés de la période choisie (lib/flowSummary.js), en net comme Performance.
  Quatre cases : patrimoine au début, patrimoine à la fin (et l'écart), versements nets (versements, retraits et impôts ;
  part financière et part d'usage si inout les distingue),
  gain de tes placements (et la performance, versements mis à part). Montants masqués par Privacy (lib/format.js).
-->
<template>
  <!-- Même rangée de chiffres que les autres pages (components/KeyFigures.vue) -->
  <KeyFigures
    v-if="summary"
    :class="inMenuClass"
    :title="t('flowSummary.title')"
    :lead="t('flowSummary.lead')"
    :items="kpis"
    title-id="titre-chiffres-flow"
    testid="flow-summary"
  >
    <p v-if="!summary.flowsKnown" class="px-4 pb-4 text-sm text-ink-2 sm:px-6">{{ t('flowSummary.noInout') }}</p>
  </KeyFigures>
</template>

<script setup>
import { inMenuClass, sideRow, useSideFigures } from '../lib/sideFigures.js'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import KeyFigures from './KeyFigures.vue'
import { flowSummary } from '../lib/flowSummary.js'
import { splitText } from '../lib/flowWealth.js'
import { formatAmount, formatAmountChange, formatChange, formatDateLong, formatMonthKey } from '../lib/format.js'

const { t } = useI18n()

const props = defineProps({
  history: { type: Object, default: null }, // table history (mois prochain compris), déjà lue par les graphiques
  inout: { type: Object, default: null }, // table inout, si elle est lue
  period: { type: Object, default: () => ({}) }, // { year } ou { from, to } (PeriodPicker)
})

const summary = computed(() => {
  try {
    return flowSummary(props.history, props.inout, props.period)
  } catch {
    return null // colonnes manquantes : les graphiques disent déjà ce qui ne va pas
  }
})

const kpis = computed(() => {
  const s = summary.value
  if (!s) return []
  return [
    { key: 'start', label: t('flowSummary.valueAt', { date: formatDateLong(s.start.iso) }), value: formatAmount(s.start.value), hint: t('flowSummary.startHint') },
    {
      key: 'end',
      label: t('flowSummary.valueAt', { date: formatDateLong(s.end.iso) }),
      value: formatAmount(s.end.value),
      hint: t('flowSummary.change', { amount: formatAmountChange(s.change) }),
    },
    {
      key: 'flows',
      label: t('flowSummary.netFlows'),
      value: s.flowsKnown ? formatAmountChange(s.netFlows) : '–',
      hint: s.flowsKnown
        ? [t('flowSummary.flowsHint', { in: formatAmountChange(s.inflows), out: formatAmountChange(-s.outflows) }), splitText(s.split)].filter(Boolean).join(' · ')
        : t('flowSummary.flowsUnknown'),
    },
    {
      key: 'gain',
      label: t('flowSummary.gain'),
      value: s.flowsKnown ? formatAmountChange(s.gain) : '–',
      hint: s.twr === null ? t('flowSummary.flowsUnknown') : t('flowSummary.performance', { rate: formatChange(s.twr) }),
    },
  ]
})

// Dans le menu de gauche, comme une addition : départ + versé + gagné = arrivée
useSideFigures(() => {
  const s = summary.value
  if (!s) return null
  const [start, end, flows, gain] = kpis.value
  return {
    period: t('sideFigures.range', { from: formatMonthKey(s.start.iso.slice(0, 7)), to: formatMonthKey(s.end.iso.slice(0, 7)) }),
    rows: [
      sideRow(start, { label: t('sideFigures.start') }),
      sideRow(flows, { label: t('sideFigures.paid'), sub: true }),
      sideRow(gain, { label: t('sideFigures.gained'), sub: true }),
      sideRow(end, { label: t('sideFigures.end') }),
      s.twr === null ? null : { key: 'twr', label: t('sideFigures.performance'), value: formatChange(s.twr), negative: s.twr < 0 },
    ].filter(Boolean),
    note: s.flowsKnown ? '' : t('flowSummary.noInout'),
  }
})
</script>
