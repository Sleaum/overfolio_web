<!--
  Annual review : les alertes de l'année choisie (lib/yearAlerts.js), avec les mêmes en-têtes que celles du mois sur
  Snapshot (fix:, warn:, info:). Un bilan : pas de bouton « Vu ».
-->
<template>
  <AlertList
    :title="t('yearAlerts.title', { year: review.year })"
    :lead="t('yearAlerts.lead', LIMITS)"
    :none="t('yearAlerts.none')"
    :alerts="alerts"
    title-id="titre-alertes-annee"
    testid="year-alert"
  />
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AlertList from './AlertList.vue'
import { formatAmount, formatAmountChange, formatChange, formatDateLong, percent } from '../lib/format.js'
import { MOVE_LIMITS } from '../lib/priceMoves.js'
import { YEAR_LIMITS, yearAlerts } from '../lib/yearAlerts.js'

const { t } = useI18n()

const props = defineProps({
  review: { type: Object, required: true }, // bilan de l'année (lib/annualReview.js)
  history: { type: Object, required: true },
})

const LIMITS = { drawdown: percent(YEAR_LIMITS.drawdown), drop: percent(MOVE_LIMITS.drop) }

const TEXTS = {
  gaps: ({ count }) => t('yearAlerts.gaps', { count }, count),
  decline: ({ change }) => t('yearAlerts.decline', { amount: formatAmountChange(change) }),
  loss: ({ twr }) => t('yearAlerts.loss', { twr: formatChange(twr) }),
  drawdown: ({ depth, from, to }) => t('yearAlerts.drawdown', { depth: formatChange(depth), from: formatDateLong(from), to: formatDateLong(to) }),
  withdrawals: ({ amount }) => t('yearAlerts.withdrawals', { amount: formatAmount(amount) }),
  drop: ({ drop }) => t('yearAlerts.drop', { name: drop.label, change: percent(Math.abs(drop.change)), date: formatDateLong(drop.high) }),
  taxes: ({ amount }) => t('yearAlerts.taxes', { amount: formatAmount(amount) }),
}

const alerts = computed(() => yearAlerts(props.review, props.history).map((alert) => ({ ...alert, text: TEXTS[alert.key](alert) })))
</script>
