<!--
  Your plan, phase de capitalisation : la part de chaque actif dans ton versement. Saisis la part ou le montant, l'autre se
  calcule ; sans rien saisi, ta cible (ou ta répartition d'aujourd'hui). Gardée avec ta cible (split, lib/modelTarget.js).
  `disabled` : pendant un essai.
-->
<template>
  <div data-testid="plan-split">
    <p class="text-sm text-ink-2">{{ t(`lifePlan.split.${basis}`) }}</p>
    <table v-if="rows.length" class="mt-3 w-full border-collapse text-sm">
      <thead class="border-b border-line-strong text-xs text-ink-3">
        <tr>
          <th scope="col" class="py-2 pr-2 text-left font-medium">{{ t('market.asset') }}</th>
          <th scope="col" class="py-2 pr-2 text-right font-medium">{{ t('lifePlan.split.share') }}</th>
          <th scope="col" class="py-2 text-right font-medium">{{ t('lifePlan.split.amount', { currency: currencyLabel() }) }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.key" class="border-b border-line">
          <th scope="row" class="py-1.5 pr-2 text-left font-medium text-ink">{{ row.label }}</th>
          <td class="py-1.5 pr-2 text-right">
            <input
              :key="`${row.key}-part-${row.share}`"
              type="number"
              inputmode="decimal"
              min="0"
              max="100"
              step="1"
              :value="row.share"
              :disabled="disabled"
              :aria-label="t('lifePlan.split.a11yShare', { asset: row.label })"
              :data-testid="`split-share-${row.key}`"
              :class="INPUT"
              @change="setShare(row.key, $event.target.value)"
            />
          </td>
          <td class="py-1.5 text-right">
            <!-- Montant : masqué par Privacy, il n'est alors qu'à lire -->
            <span v-if="privacyMode || !(monthly > 0)" class="tabular-nums text-ink-2">{{ formatAmount(row.amount) }}</span>
            <input
              v-else
              :key="`${row.key}-montant-${row.amount}`"
              type="number"
              inputmode="decimal"
              min="0"
              step="10"
              :value="row.amount"
              :disabled="disabled"
              :aria-label="t('lifePlan.split.a11yAmount', { asset: row.label })"
              :data-testid="`split-amount-${row.key}`"
              :class="INPUT"
              @change="setAmount(row.key, $event.target.value)"
            />
          </td>
        </tr>
      </tbody>
      <tfoot class="font-semibold text-ink">
        <tr>
          <th scope="row" class="py-2 pr-2 text-left">{{ t('planBar.short.total') }}</th>
          <td class="py-2 pr-2 text-right tabular-nums" data-testid="split-total">{{ formatDecimal(total) }} %</td>
          <td class="py-2 text-right tabular-nums">{{ formatAmount((Math.max(0, monthly) * total) / 100) }}</td>
        </tr>
      </tfoot>
    </table>
    <p v-if="rows.length && Math.abs(total - 100) >= 0.5" class="mt-2 text-xs text-warning">{{ t('lifePlan.split.notHundred') }}</p>
    <button
      v-if="basis === 'mine' && !disabled"
      type="button"
      class="mt-2 text-sm font-semibold text-accent underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      data-testid="split-reset"
      @click="updateTarget({ split: {} })"
    >
      {{ t('lifePlan.split.reset') }}
    </button>
    <p class="mt-2 text-xs text-ink-3">{{ t('planBar.usedBy') }} <span class="font-semibold text-ink-2">{{ FIELD_PAGES.split.join(' · ') }}</span></p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePlan } from '../../composables/usePlan.js'
import { capitalize, currencyLabel, formatAmount, formatDecimal } from '../../lib/format.js'
import { modelTarget, updateTarget } from '../../lib/modelTarget.js'
import { FIELD_PAGES } from '../../lib/planForm.js'
import { privacyMode } from '../../lib/privacy.js'

defineProps({ disabled: { type: Boolean, default: false } })

const INPUT = 'w-20 rounded-md border border-line-strong bg-paper px-2 py-1 text-right tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 sm:w-24'

const { t } = useI18n()
const { sheet, current } = usePlan()

const monthly = computed(() => current.value.monthly)
const basis = computed(() => sheet.value.mixBasis ?? 'today')
const round = (value) => Math.round(value * 10) / 10
// Les parts saisies telles quelles ; sinon celles utilisées
const shares = computed(() =>
  Object.fromEntries((sheet.value.mix ?? []).map((bucket) => [bucket.key, round(basis.value === 'mine' ? (modelTarget.value.split[bucket.key] ?? 0) : bucket.share * 100)])),
)
const rows = computed(() =>
  (sheet.value.mix ?? []).map((bucket) => ({
    key: bucket.key,
    label: capitalize(bucket.label),
    share: shares.value[bucket.key],
    amount: Math.round((Math.max(0, monthly.value) * shares.value[bucket.key]) / 100),
  })),
)
// Les parts utilisées font 100 % : leur arrondi ne doit pas le faire mentir
const total = computed(() => (basis.value === 'mine' ? Object.values(shares.value).reduce((sum, value) => sum + value, 0) : rows.value.length ? 100 : 0))

function setShare(key, raw) {
  const value = Number(String(raw).replace(',', '.'))
  if (!Number.isFinite(value)) return
  updateTarget({ split: { ...shares.value, [key]: Math.min(100, Math.max(0, round(value))) } })
}
const setAmount = (key, raw) => setShare(key, (Number(String(raw).replace(',', '.')) / monthly.value) * 100)
</script>
