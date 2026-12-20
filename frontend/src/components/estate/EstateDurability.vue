<!--
  Models > Estate, « Durabilité » (views/ModelsEstatePage.vue, avant le dossier) : ce que devient ton patrimoine sur deux
  générations (twoGenerations de lib/estateDurability.js, graphique lib/charts/estate.js, masquable :
  models-estate-generations), combien de temps chaque enfant peut vivre comme toi avec ce qu'il reçoit (lifestyle :
  années couvertes, rendement réel nécessaire jusqu'à ses 90 ans, pour vivre des revenus, simulation de Monte-Carlo),
  et la gouvernance familiale (estate.governance). Tes dépenses par an : estate.lifestyle (en euros), sinon celles de
  FIRE (converties de la devise d'affichage). Props : `params` (estateParams, en euros), `result` (succession),
  `toDisplay` et `toEur` (conversions).
-->
<template>
  <section aria-labelledby="titre-durabilite" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="estate-durability">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-durabilite" class="text-h3 text-ink">{{ t('estatePage.durability.title') }}</h2>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.durability.lead') }}</p>
    </div>

    <p v-if="!generations" class="px-4 py-4 text-sm text-ink-2 sm:px-6">{{ t('estatePage.risks.none') }}</p>
    <template v-else>
      <!-- Deux générations -->
      <div class="p-4 sm:p-6" data-testid="estate-generations">
        <p class="max-w-3xl text-sm text-ink" data-testid="estate-generations-sentence">{{ generationsText }}</p>
        <BaseChart v-if="isChartVisible('models-estate-generations')" class="mt-3" :option="generationsOption" :height="280" :label="generationsText" />
        <p class="mt-2 text-xs text-ink-3">{{ t('estatePage.durability.generationsHint', { count: grandchildren }, grandchildren) }}</p>
      </div>

      <!-- Niveau de vie de chaque enfant -->
      <div class="border-t border-line p-4 sm:p-6">
        <div class="max-w-xs">
          <label for="estate-train" class="block text-sm text-ink-2">{{ t('estatePage.durability.expenses') }}</label>
          <input
            id="estate-train"
            type="number"
            min="0"
            step="1000"
            :value="settings.lifestyle ?? ''"
            :placeholder="fireExpenses ? String(Math.round(fireExpenses)) : ''"
            :class="[INPUT, 'mt-1 w-full']"
            aria-describedby="estate-train-aide"
            @change="setLifestyle($event.target.value)"
          />
          <p id="estate-train-aide" class="mt-1 text-xs text-ink-3">{{ t('estatePage.durability.expensesHint') }}</p>
        </div>
        <p v-if="!(expenses > 0)" class="mt-3 text-sm text-ink-2">{{ t('estatePage.durability.needExpenses') }}</p>
        <p v-else-if="!rows.length" class="mt-3 text-sm text-ink-2">{{ t('estatePage.gifts.needPeople') }}</p>
        <div v-else class="mt-4 overflow-x-auto">
          <table class="w-full min-w-[46rem] border-collapse text-sm" data-testid="estate-lifestyle">
            <caption class="sr-only">{{ t('estatePage.durability.caption') }}</caption>
            <thead>
              <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
                <th scope="col" class="py-3 pr-3">{{ t('estatePage.succession.heir') }}</th>
                <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.succession.heirNet') }}</th>
                <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.durability.cover') }}</th>
                <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.durability.required', { age: LIFE_AGE }) }}</th>
                <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.durability.perpetual') }}</th>
                <th scope="col" class="py-3 pl-3 text-right">{{ t('estatePage.durability.success', { age: LIFE_AGE }) }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.key" class="border-b border-line last:border-b-0">
                <th scope="row" class="py-2.5 pr-3 text-left font-medium text-ink">{{ childName(row.index) }}</th>
                <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(toDisplay(row.capital)) }}</td>
                <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ t('estatePage.durability.yearsValue', { years: formatDecimal(row.cover) }) }}</td>
                <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ row.required === null ? t('estatePage.durability.tooMuch') : percent(row.required) }}</td>
                <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ row.perpetual === null ? '–' : percent(row.perpetual) }}</td>
                <td class="py-2.5 pl-3 text-right tabular-nums font-semibold" :class="successClass(row.success)">{{ row.success === null ? '–' : percent(row.success) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-2 text-xs text-ink-3">{{ t('estatePage.durability.lifestyleHint', { inflation: percent(inflation), mu: percent(HEIR_PORTFOLIO.mu), sigma: percent(HEIR_PORTFOLIO.sigma) }) }}</p>
        </div>
      </div>

      <!-- Gouvernance familiale -->
      <fieldset class="border-t border-line p-4 sm:p-6" data-testid="estate-governance">
        <legend class="sr-only">{{ t('estatePage.durability.governance') }}</legend>
        <p class="text-sm font-semibold text-ink" aria-hidden="true">{{ t('estatePage.durability.governance') }}</p>
        <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.durability.governanceLead') }}</p>
        <ul class="mt-3 grid gap-3 md:grid-cols-2">
          <li v-for="key in GOVERNANCE" :key="key">
            <label class="inline-flex cursor-pointer items-start gap-2 text-sm text-ink">
              <input type="checkbox" class="mt-0.5 h-4 w-4 accent-accent" :checked="Boolean(settings.governance?.[key])" :data-testid="`estate-governance-${key}`" @change="setGovernance(key, $event.target.checked)" />
              <span>
                {{ t(`estatePage.durability.items.${key}.name`) }}
                <span class="mt-0.5 block text-xs text-ink-3">{{ t(`estatePage.durability.items.${key}.hint`) }}</span>
              </span>
            </label>
          </li>
        </ul>
      </fieldset>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../charts/BaseChart.vue'
import { useTheme } from '../../composables/useTheme.js'
import { estateGenerationsOption } from '../../lib/charts/estate.js'
import { DEFAULT_GRANDCHILDREN, GOVERNANCE, HEIR_PORTFOLIO, LIFE_AGE, lifestyle, twoGenerations } from '../../lib/estateDurability.js'
import { estateSettings, updateEstate } from '../../lib/estateSettings.js'
import { FIRE_DEFAULTS } from '../../lib/fire.js'
import { fireSettings } from '../../lib/fireSettings.js'
import { formatAmount, formatDecimal, percent } from '../../lib/format.js'
import { isChartVisible } from '../../lib/hiddenCharts.js'
import { chartInk } from '../../lib/palette.js'

const props = defineProps({
  params: { type: Object, required: true },
  result: { type: Object, default: null },
  toDisplay: { type: Function, required: true },
  toEur: { type: Function, required: true },
})

const { t } = useI18n()
const theme = useTheme()

const INPUT = 'rounded-lg border border-line-strong bg-paper px-3 py-2 text-sm tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const thisYear = new Date().getFullYear()

const settings = computed(() => estateSettings.value)
const childName = (index) => {
  const child = settings.value.children?.[index]
  const name = t('estatePage.family.child', { n: index + 1 })
  return child?.birthYear ? `${name} (${child.birthYear})` : name
}

/* ---------- Deux générations ---------- */

// Petits-enfants par enfant : ceux indiqués dans Ta famille, sinon 2
const grandchildren = computed(() => {
  const kids = settings.value.children?.length ?? 0
  const small = settings.value.grandchildren?.length ?? 0
  return kids && small ? Math.max(1, Math.round(small / kids)) : DEFAULT_GRANDCHILDREN
})
const generations = computed(() => twoGenerations(props.params, props.result, grandchildren.value))
const generationsText = computed(() => {
  const g = generations.value
  return t('estatePage.durability.generations', {
    today: formatAmount(props.toDisplay(g.today)),
    first: formatAmount(props.toDisplay(g.first.net)),
    second: formatAmount(props.toDisplay(g.second.net)),
    share: percent(g.today > 0 ? g.second.net / g.today : 0),
  })
})
const ink = computed(() => chartInk(theme.isDark.value ? 'dark' : 'light'))
const generationsOption = computed(() => {
  const g = generations.value
  const shown = {
    today: props.toDisplay(g.today),
    first: { tax: props.toDisplay(g.first.tax), net: props.toDisplay(g.first.net) },
    second: { tax: props.toDisplay(g.second.tax), net: props.toDisplay(g.second.net) },
  }
  return estateGenerationsOption(shown, [t('estatePage.durability.labels.today'), t('estatePage.durability.labels.children'), t('estatePage.durability.labels.grandchildren')], ink.value)
})

/* ---------- Niveau de vie ---------- */

// Dépenses de FIRE (devise d'affichage) en euros, à défaut des tiennes
const fireExpenses = computed(() => (fireSettings.value.expenses ? props.toEur(fireSettings.value.expenses) : null))
const expenses = computed(() => settings.value.lifestyle ?? fireExpenses.value ?? null)
const inflation = computed(() => (fireSettings.value.inflation ?? FIRE_DEFAULTS.inflation) / 100)
function setLifestyle(raw) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  updateEstate({ lifestyle: text === '' || !Number.isFinite(value) ? null : Math.min(1e8, Math.max(0, Math.round(value))) })
}
const rows = computed(() =>
  expenses.value > 0
    ? lifestyle(props.result, {
        expenses: expenses.value,
        inflation: inflation.value,
        birthYears: (settings.value.children ?? []).map((child) => child.birthYear),
        thisYear,
      })
    : [],
)
const successClass = (value) => (value === null ? 'text-ink-2' : value >= 0.9 ? 'text-success' : value >= 0.6 ? 'text-warning' : 'text-danger')

/* ---------- Gouvernance ---------- */

function setGovernance(key, on) {
  const next = { ...(settings.value.governance ?? {}) }
  if (on) next[key] = true
  else delete next[key]
  updateEstate({ governance: Object.keys(next).length ? next : null })
}
</script>
