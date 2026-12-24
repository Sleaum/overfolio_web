<!--
  Annual review : les alertes de l'année choisie (lib/yearAlerts.js), avec les mêmes en-têtes que celles du mois sur
  Snapshot (fix:, warn:, info:). Un bilan : pas de bouton « Vu ».
-->
<template>
  <section aria-labelledby="titre-alertes-annee" class="rounded-xl border border-line bg-paper shadow-soft" data-testid="year-alerts">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-alertes-annee" class="text-h3 text-ink">{{ t('yearAlerts.title', { year: review.year }) }}</h2>
      <p class="mt-1 text-sm text-ink-3">{{ t('yearAlerts.lead', LIMITS) }}</p>
    </div>
    <p v-if="!alerts.length" class="px-4 py-4 text-ink-2 sm:px-6" data-testid="year-alerts-none">{{ t('yearAlerts.none') }}</p>
    <ul v-else class="divide-y divide-line">
      <li v-for="alert in alerts" :key="alert.id" class="px-4 py-3 sm:px-6" :data-testid="`year-alert-${alert.key}`">
        <p class="break-words text-ink">
          <code class="mr-1 font-mono text-sm font-semibold" :class="TAG_COLORS[alert.tag]" :title="t(`monthAlerts.tags.${alert.tag}`)">{{ alert.tag }}:</code>
          <span class="sr-only">{{ t(`monthAlerts.tags.${alert.tag}`) }}.</span>
          {{ alert.text }}
        </p>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatAmount, formatAmountChange, formatChange, formatDateLong, percent } from '../lib/format.js'
import { MOVE_LIMITS } from '../lib/priceMoves.js'
import { YEAR_LIMITS, yearAlerts } from '../lib/yearAlerts.js'

const { t } = useI18n()

const props = defineProps({
  review: { type: Object, required: true }, // bilan de l'année (lib/annualReview.js)
  history: { type: Object, required: true },
})

const TAG_COLORS = { fix: 'text-danger', warn: 'text-warning', info: 'text-accent' }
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
