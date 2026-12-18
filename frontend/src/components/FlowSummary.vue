<!--
  Flow, en tête de page : chiffres clés de la période choisie (lib/flowSummary.js), en net comme Performance.
  Quatre cases : patrimoine au début, patrimoine à la fin (et l'écart), versements nets (versements, retraits et impôts),
  gain de tes placements (et la performance, versements mis à part). Montants masqués par Privacy (lib/format.js).
-->
<template>
  <!-- Même rangée de chiffres que les autres pages (components/KeyFigures.vue) -->
  <KeyFigures
    v-if="summary"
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
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import KeyFigures from './KeyFigures.vue'
import { flowSummary } from '../lib/flowSummary.js'
import { formatAmount, formatAmountChange, formatChange, formatDateLong } from '../lib/format.js'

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
        ? t('flowSummary.flowsHint', { in: formatAmountChange(s.inflows), out: formatAmountChange(-s.outflows) })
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
</script>
