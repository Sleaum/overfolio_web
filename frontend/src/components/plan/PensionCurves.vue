<!--
  Your plan, carte Retraite (sous PensionTable.vue) : « Ce que tu toucherais au total, mois après mois », d'après tes
  estimations d'info-retraite.fr, saisies dans le tableau au-dessus (profil fire : pensions, pensionStart, pensionYield,
  pensionHorizon). Le graphique (lib/charts/firePensions.js) : mois par mois, le total touché depuis chaque âge de départ
  (trait plein) et ce total placé au fur et à mesure au rendement choisi (pointillés). Au-dessus, une case à cocher par
  âge : tous affichés au départ, les âges décochés sont gardés sur ton compte (pensionHidden). Dessous, replié, le
  tableau : total à l'âge de fin, placé, et l'âge où chaque départ rattrape le plus jeune (lib/firePensions.js).
  `disabled` : pendant un essai.
-->
<template>
  <section v-if="isChartVisible('models-fire-pensions')" aria-labelledby="titre-cumul-pensions" class="border-t border-line pt-4" data-testid="fire-pensions">
    <h3 id="titre-cumul-pensions" class="text-sm font-semibold text-ink">{{ t('firePensions.chart.title') }}</h3>
    <div class="mt-4 grid gap-4 sm:grid-cols-3">
      <div>
        <label for="fire-depart" class="block text-sm text-ink-2">{{ t('firePensions.start') }}</label>
        <input id="fire-depart" type="month" :value="start" :class="[INPUT, 'mt-1 w-full']" :disabled="disabled" aria-describedby="fire-depart-aide" @change="setStart($event.target.value)" />
        <p id="fire-depart-aide" class="mt-1 text-xs text-ink-3">{{ t('firePensions.startHint', { age: firstAge }) }}</p>
      </div>
      <div>
        <label for="fire-rendement-pension" class="block text-sm text-ink-2">{{ t('firePensions.yield') }}</label>
        <input
          id="fire-rendement-pension"
          type="number"
          step="0.5"
          :value="fireSettings.pensionYield ?? ''"
          :placeholder="String(PENSION_DEFAULTS.yield)"
          :class="[INPUT, 'mt-1 w-full']" :disabled="disabled"
          aria-describedby="fire-rendement-pension-aide"
          @change="setNumber('pensionYield', $event.target.value, 0.1)"
        />
        <p id="fire-rendement-pension-aide" class="mt-1 text-xs text-ink-3">{{ t('firePensions.yieldHint', { rate: formatDecimal(PENSION_DEFAULTS.yield) }) }}</p>
      </div>
      <div>
        <label for="fire-horizon" class="block text-sm text-ink-2">{{ t('firePensions.horizon') }}</label>
        <input
          id="fire-horizon"
          type="number"
          step="1"
          :value="fireSettings.pensionHorizon ?? ''"
          :placeholder="String(PENSION_DEFAULTS.horizon)"
          :class="[INPUT, 'mt-1 w-full']" :disabled="disabled"
          aria-describedby="fire-horizon-aide"
          @change="setNumber('pensionHorizon', $event.target.value, 1)"
        />
        <p id="fire-horizon-aide" class="mt-1 text-xs text-ink-3">{{ t('firePensions.horizonHint', { age: PENSION_DEFAULTS.horizon }) }}</p>
      </div>
    </div>

    <p v-if="!data" class="mt-4 rounded-lg bg-wash p-4 text-sm text-ink-2">{{ start ? t('firePensions.needAmounts') : t('firePensions.needStart') }}</p>
    <template v-else>
      <div class="mt-4">
        <p class="text-sm text-ink-3">{{ t('firePensions.chart.lead', { rate: formatDecimal(yieldRate) }) }}</p>
        <!-- Âges affichés : tous cochés au départ, choix gardé sur ton compte (profil fire.pensionHidden) -->
        <fieldset class="mt-3" data-testid="fire-pensions-shown">
          <legend class="sr-only">{{ t('firePensions.chart.show') }}</legend>
          <div class="flex flex-wrap gap-x-5 gap-y-2">
            <label v-for="curve in data.curves" :key="curve.age" class="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
              <input type="checkbox" class="h-4 w-4 accent-accent" :checked="!hidden.includes(curve.age)" @change="toggle(curve.age, $event.target.checked)" />
              <span class="h-1 w-4 rounded-full" :style="{ backgroundColor: seriesColor(colors[curve.age]) }" aria-hidden="true"></span>
              {{ t('firePensions.chart.age', { age: curve.age }) }}
            </label>
          </div>
        </fieldset>
        <p v-if="!shownCount" class="mt-4 rounded-lg bg-wash p-4 text-sm text-ink-2">{{ t('firePensions.chart.noneShown') }}</p>
        <BaseChart v-else class="mt-2" :option="option" :height="380" :min-width="560" :label="summaryText" />
      </div>
      <details class="mt-4">
        <summary class="cursor-pointer text-sm font-semibold text-accent">{{ t('firePensions.table.open') }}</summary>
      <div class="mt-2 overflow-x-auto">
        <table class="w-full min-w-[46rem] border-collapse text-sm" data-testid="fire-pensions-table">
          <caption class="sr-only">{{ t('firePensions.table.caption') }}</caption>
          <thead>
            <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
              <th scope="col" class="px-4 py-3 sm:px-6">{{ t('firePensions.table.age') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('firePensions.table.monthly') }}</th>
              <th scope="col" class="px-3 py-3">{{ t('firePensions.table.start') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('firePensions.table.total', { age: horizon }) }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('firePensions.table.invested', { rate: formatDecimal(yieldRate) }) }}</th>
              <th scope="col" class="px-4 py-3 text-right sm:px-6">{{ t('firePensions.table.catchUp', { age: data.firstAge }) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in data.summary" :key="row.age" class="border-b border-line last:border-b-0">
              <th scope="row" class="px-4 py-2.5 text-left font-medium text-ink sm:px-6">{{ t('firePensions.chart.age', { age: row.age }) }}</th>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(row.monthly) }}</td>
              <td class="px-3 py-2.5 text-ink-2">{{ formatMonthKey(row.start) }}</td>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(row.total) }}</td>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(row.invested) }}</td>
              <td class="px-4 py-2.5 text-right text-ink-2 sm:px-6">{{ row.age === data.firstAge ? '–' : catchUpText(row) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="mt-2 text-xs text-ink-3">{{ t('firePensions.table.note') }}</p>
      </details>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../charts/BaseChart.vue'
import { useTheme } from '../../composables/useTheme.js'
import { firePensionsOption, pensionColors } from '../../lib/charts/firePensions.js'
import { PENSION_DEFAULTS, pensionCurves } from '../../lib/firePensions.js'
import { fireSettings, updateFire } from '../../lib/fireSettings.js'
import { formatAmount, formatDecimal, formatMonthKey } from '../../lib/format.js'
import { isChartVisible } from '../../lib/hiddenCharts.js'
import { retirement } from '../../lib/lifePlan.js'
import { chartInk, seriesColor } from '../../lib/palette.js'

defineProps({ disabled: { type: Boolean, default: false } })

const { t } = useI18n()
const theme = useTheme()

const INPUT = 'rounded-lg border border-line-strong bg-paper px-3 py-2 tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50'
const pensions = computed(() => fireSettings.value.pensions ?? {})
const filled = computed(() => Object.keys(pensions.value).map(Number).filter((age) => pensions.value[age] > 0).sort((a, b) => a - b))
const firstAge = computed(() => (filled.value.length ? Math.min(...filled.value) : retirement(fireSettings.value).age))
// Premier départ : celui réglé, sinon janvier de l'année où tu as cet âge
const start = computed(() => fireSettings.value.pensionStart ?? (fireSettings.value.birthYear ? `${fireSettings.value.birthYear + firstAge.value}-01` : ''))
const yieldRate = computed(() => fireSettings.value.pensionYield ?? PENSION_DEFAULTS.yield)
const horizon = computed(() => Math.max(firstAge.value + 1, fireSettings.value.pensionHorizon ?? PENSION_DEFAULTS.horizon))

const data = computed(() => pensionCurves({ pensions: pensions.value, start: start.value, horizon: horizon.value, yieldRate: yieldRate.value }))
// Âges décochés (profil fire.pensionHidden) : rien de décoché au départ, tous les âges sont affichés
const hidden = computed(() => fireSettings.value.pensionHidden ?? [])
const colors = computed(() => pensionColors(data.value?.curves ?? []))
const shownCount = computed(() => (data.value?.curves ?? []).filter((curve) => !hidden.value.includes(curve.age)).length)
function toggle(age, shown) {
  const next = new Set(hidden.value)
  if (shown) next.delete(age)
  else next.add(age)
  updateFire({ pensionHidden: next.size ? [...next].sort((a, b) => a - b) : null })
}
const option = computed(() =>
  firePensionsOption(data.value, formatDecimal(yieldRate.value), chartInk(theme.isDark.value ? 'dark' : 'light'), hidden.value),
)
const summaryText = computed(() => t('firePensions.chart.summary', { count: shownCount.value, age: horizon.value, rate: formatDecimal(yieldRate.value) }))

/** « à 79 ans et 8 mois » ; « pas avant 90 ans ». */
function catchUpText(row) {
  const text = (value) => {
    if (value === null) return t('firePensions.table.never', { age: horizon.value })
    const years = Math.floor(value)
    const months = Math.round((value - years) * 12)
    return months ? t('firePensions.table.atAgeMonths', { age: years, months }) : t('firePensions.table.atAge', { age: years })
  }
  return t('firePensions.table.catchUpRow', { total: text(row.catchUp), invested: text(row.catchUpInvested) })
}

/* ---------- Réglages (profil fire) ---------- */

function setStart(value) {
  updateFire({ pensionStart: /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null })
}
function setNumber(key, raw, step) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  if (text === '' || !Number.isFinite(value)) return updateFire({ [key]: null })
  const limits = key === 'pensionYield' ? [-5, 20] : [60, 120]
  updateFire({ [key]: Math.min(limits[1], Math.max(limits[0], Math.round(value / step) * step)) })
}
</script>
