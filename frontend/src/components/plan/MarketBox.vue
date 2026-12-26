<!--
  Your plan, hypothèses de marché (lib/market.js) : le rendement et les frais annuels de chaque type d'actif, dépliables
  en sous-types, et le rendement moyen net qui en résulte. Une case vide reprend la valeur proposée (en gris) ; un
  sous-type vide reprend son type. Gardées sur ton compte. `disabled` : pendant un essai.
-->
<template>
  <div data-testid="plan-market">
    <p class="text-sm text-ink-2">{{ t('market.lead') }}</p>
    <div class="mt-3 overflow-x-auto">
      <table class="w-full border-collapse text-sm">
        <thead class="border-b border-line-strong text-xs text-ink-3">
          <tr>
            <th scope="col" class="py-2 pr-2 sm:pr-3 text-left font-medium">{{ t('market.asset') }}</th>
            <th scope="col" class="py-2 pr-2 sm:pr-3 text-right font-medium">{{ t('market.return') }}</th>
            <th scope="col" class="py-2 pr-2 sm:pr-3 text-right font-medium">{{ t('market.fees') }}</th>
            <th scope="col" class="py-2 text-right font-medium">{{ t('market.net') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="line in lines" :key="line.id" class="border-b border-line" :data-testid="`market-row-${line.id}`">
            <th scope="row" class="py-1.5 pr-2 sm:pr-3 text-left font-medium" :class="line.sub === null ? 'text-ink' : 'pl-5 text-ink-2'">
              <button
                v-if="line.sub === null && line.subs"
                type="button"
                class="mr-1 w-4 text-ink-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                :aria-expanded="open.has(line.asset)"
                :aria-label="t(open.has(line.asset) ? 'market.hide' : 'market.show', { asset: line.label })"
                :data-testid="`market-toggle-${line.asset}`"
                @click="toggle(line.asset)"
              >
                {{ open.has(line.asset) ? '▾' : '▸' }}
              </button>
              <span v-else-if="line.sub === null" class="mr-1 inline-block w-4"></span>
              {{ line.label }}
            </th>
            <td v-for="field in ['mu', 'fees']" :key="field" class="py-1.5 pr-2 sm:pr-3 text-right">
              <input
                :key="`${line.id}-${field}-${line.values[field]}-${line.own[field]}`"
                type="number"
                inputmode="decimal"
                :step="field === 'mu' ? 0.5 : 0.05"
                :min="MARKET_LIMITS[field].min"
                :max="MARKET_LIMITS[field].max"
                :value="line.own[field] ? line.values[field] : ''"
                :placeholder="String(line.values[field])"
                :disabled="disabled"
                :aria-label="t(field === 'mu' ? 'market.a11yReturn' : 'market.a11yFees', { asset: line.label })"
                :data-testid="`market-${field}-${line.id}`"
                class="w-16 rounded-md sm:w-20 border border-line-strong bg-paper px-2 py-1 text-right tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                @change="change(line, field, $event.target.value)"
              />
            </td>
            <td class="py-1.5 text-right font-semibold tabular-nums text-ink" :data-testid="`market-net-${line.id}`">{{ formatDecimal(line.net) }} %</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="average !== null" class="mt-3 text-sm font-semibold text-ink" data-testid="market-average">
      {{ t(`market.average.${byTarget ? 'target' : 'today'}`, { rate: formatDecimal(average) }) }}
    </p>
    <p v-if="marketError" role="alert" class="mt-2 text-sm text-danger">{{ t('planBar.saveError', { message: marketError }) }}</p>
    <p class="mt-2 text-xs text-ink-3">{{ t('planBar.usedBy') }} <span class="font-semibold text-ink-2">{{ FIELD_PAGES.market.join(' · ') }}</span></p>
  </div>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePlan } from '../../composables/usePlan.js'
import { capitalize, formatDecimal } from '../../lib/format.js'
import { MARKET_LIMITS, market, marketError, marketRows, setAssumption } from '../../lib/market.js'
import { modelTarget } from '../../lib/modelTarget.js'
import { FIELD_PAGES } from '../../lib/planForm.js'
import { financialShares, targetSum } from '../../lib/target.js'
import { usageSubtypes, withoutUsage } from '../../lib/usageWealth.js'

defineProps({ disabled: { type: Boolean, default: false } })

const { t } = useI18n()
const { portfolio, sheet } = usePlan()

const targetShares = computed(() => (modelTarget.value.basis === 'types' ? financialShares(modelTarget.value) : {}))
const byTarget = computed(() => Math.abs(targetSum(targetShares.value) - 100) < 0.01)
const rows = computed(() => {
  const held = portfolio.data.value ? withoutUsage(portfolio.data.value, usageSubtypes.value) : null
  const extra = Object.entries(targetShares.value)
    .filter(([, share]) => share > 0)
    .map(([key]) => key)
  try {
    return marketRows(held, market.value, extra)
  } catch {
    return [] // feuille sans les colonnes attendues
  }
})
const average = computed(() => sheet.value.rate)

const open = reactive(new Set())
const toggle = (asset) => (open.has(asset) ? open.delete(asset) : open.add(asset))

const own = (custom) => ({ mu: custom.includes('mu'), fees: custom.includes('fees') })
/** Une ligne par type, suivie de ses sous-types quand il est déplié. */
const lines = computed(() =>
  rows.value.flatMap((row) => {
    const label = capitalize(row.label)
    const head = { id: row.key, asset: row.key, sub: null, label, subs: row.subs.length > 0, values: { mu: row.mu, fees: row.fees }, own: own(row.custom), net: row.net }
    if (!open.has(row.key)) return [head]
    return [
      head,
      ...row.subs.map((sub) => ({ id: `${row.key}-${sub.key}`, asset: row.key, sub: sub.key, label: capitalize(sub.label), values: { mu: sub.mu, fees: sub.fees }, own: own(sub.custom), net: sub.net })),
    ]
  }),
)

/** Case vide : la valeur proposée ; sinon le nombre, borné. */
function change(line, field, raw) {
  const text = String(raw).trim().replace(',', '.')
  const value = Number(text)
  const { min, max } = MARKET_LIMITS[field]
  setAssumption(line.asset, line.sub, field, text === '' || !Number.isFinite(value) ? null : Math.min(max, Math.max(min, value)))
}
</script>
