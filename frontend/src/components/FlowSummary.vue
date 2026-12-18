<!--
  Flow, en tête de page : chiffres clés de la période choisie (lib/flowSummary.js), en net comme Performance.
  Quatre cases : patrimoine au début, patrimoine à la fin (et l'écart), versements nets (versements, retraits et impôts),
  gain de tes placements (et la performance, versements mis à part). Montants masqués par Privacy (lib/format.js).
-->
<template>
  <section
    v-if="summary"
    aria-labelledby="titre-chiffres-flow"
    class="rounded-xl border border-line bg-paper shadow-soft"
    data-testid="flow-summary"
  >
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-chiffres-flow" class="text-h3 text-ink">{{ t('flowSummary.title') }}</h2>
      <p class="mt-1 text-sm text-ink-2">{{ t('flowSummary.lead') }}</p>
    </div>
    <dl class="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-4">
      <div v-for="kpi in kpis" :key="kpi.key" class="rounded-lg border border-line bg-wash p-4">
        <dt class="text-sm text-ink-2">{{ kpi.label }}</dt>
        <dd class="mt-1 text-2xl font-bold tabular-nums text-ink">{{ kpi.value }}</dd>
        <dd class="mt-1 text-sm tabular-nums text-ink-3">{{ kpi.hint }}</dd>
      </div>
    </dl>
    <p v-if="!summary.flowsKnown" class="px-4 pb-4 text-sm text-ink-2 sm:px-6">{{ t('flowSummary.noInout') }}</p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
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
