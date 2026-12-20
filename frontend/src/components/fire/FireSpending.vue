<!--
  Models > FIRE, « Ce que coûte une dépense » (views/ModelsFirePage.vue, sous les leviers) : de combien une dépense
  repousse ta date d'indépendance, une fois (ton capital baisse d'autant) ou chaque mois (tes dépenses montent, ton
  épargne baisse) ; en jours pour un petit achat (spendingCost de lib/fireSpending.js). Montant et choix restent dans la
  page (rien n'est gardé). Props : les mêmes hypothèses que firePlan.
-->
<template>
  <div class="mt-5 rounded-lg border border-line p-4" data-testid="fire-spending">
    <h3 class="font-semibold text-ink">{{ t('fireSpending.title') }}</h3>
    <div class="mt-3 flex flex-wrap items-end gap-3">
      <div>
        <label for="fire-depense" class="block text-sm text-ink-2">{{ t('fireSpending.amount', { currency: currencyLabel() }) }}</label>
        <input
          id="fire-depense"
          v-model.number="amount"
          type="number"
          min="0"
          step="100"
          class="mt-1 w-40 rounded-lg border border-line-strong bg-paper px-3 py-2 text-right tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
      </div>
      <SegmentedControl v-model="when" :options="WHEN" :label="t('fireSpending.when')" />
    </div>
    <p class="mt-3 text-ink" aria-live="polite" data-testid="fire-spending-result">{{ result }}</p>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import SegmentedControl from '../ui/SegmentedControl.vue'
import { currencyLabel, formatAmount, formatNumber } from '../../lib/format.js'
import { spendingCost } from '../../lib/fireSpending.js'

const props = defineProps({
  financial: { type: Number, required: true },
  expenses: { type: Number, required: true }, // dépenses annuelles
  monthly: { type: Number, required: true },
  rate: { type: Number, required: true },
  inflation: { type: Number, required: true },
  withdrawalRate: { type: Number, required: true },
})

const { t } = useI18n()

const WHEN = [
  { value: 'once', label: t('fireSpending.once') },
  { value: 'monthly', label: t('fireSpending.monthly') },
]
const amount = ref(1000)
const when = ref('once')

/** Délai lisible : en jours jusqu'à deux mois, puis en mois, puis en années et mois. */
function delayText(cost) {
  const days = Math.round(cost.days)
  if (days < 61) return t('fireSpending.days', { n: formatNumber(days) }, days)
  const months = Math.round(cost.delay)
  const years = Math.floor(months / 12)
  const rest = months % 12
  const y = t('firePage.durationYears', { n: years }, years)
  const m = t('firePage.durationMonths', { n: rest }, rest)
  return !years ? m : !rest ? y : t('firePage.durationJoin', { years: y, months: m })
}

const result = computed(() => {
  const value = Number(amount.value)
  const cost = spendingCost(props, value, when.value === 'monthly')
  if (!cost) return t('fireSpending.empty')
  if (cost.delay === null) return t('fireSpending.never')
  const delay = delayText(cost)
  return when.value === 'monthly'
    ? t('fireSpending.resultMonthly', { amount: formatAmount(value), number: formatAmount(cost.number), delay })
    : t('fireSpending.resultOnce', { amount: formatAmount(value), delay })
})
</script>
