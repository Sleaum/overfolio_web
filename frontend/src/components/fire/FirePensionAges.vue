<!--
  Models > FIRE, « Ta retraite selon l'âge de départ » (views/ModelsFirePage.vue, après le pont) : tes estimations
  d'info-retraite.fr, un montant net par mois pour chaque âge de départ, gardées sur ton compte (profil fire :
  pensions, pensionStart, pensionYield, pensionHorizon). Le graphique (lib/charts/firePensions.js) : mois par mois, le
  total touché depuis chaque âge de départ (trait plein) et ce total placé au fur et à mesure au rendement choisi
  (pointillés) ; le tableau : total à l'âge de fin, placé, et l'âge où chaque départ rattrape le plus jeune
  (lib/firePensions.js). Au-dessus du graphique, une case à cocher par âge : tous affichés au départ, les âges décochés
  sont gardés sur ton compte (pensionHidden). Props : `birthYear`, `pensionAge` (premier âge proposé), pour les valeurs
  par défaut.
-->
<template>
  <section aria-labelledby="titre-ages-depart" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="fire-pensions">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-ages-depart" class="text-h3 text-ink">{{ t('firePensions.title') }}</h2>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">
        {{ t('firePensions.lead') }}
        <a href="https://www.info-retraite.fr" target="_blank" rel="noopener" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">info-retraite.fr</a>
      </p>
    </div>

    <!-- Tes estimations et les réglages du graphique -->
    <div class="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <fieldset>
        <legend class="text-sm font-semibold text-ink">{{ t('firePensions.amounts', { currency: currencyLabel() }) }}</legend>
        <ul class="mt-2 space-y-2">
          <li v-for="age in ages" :key="age" class="flex items-center gap-3">
            <label :for="`fire-age-${age}`" class="w-20 shrink-0 text-sm text-ink-2">{{ t('firePensions.chart.age', { age }) }}</label>
            <input
              :id="`fire-age-${age}`"
              type="number"
              min="0"
              step="10"
              :value="pensions[age] ?? ''"
              :class="[INPUT, 'w-32 text-right']"
              @change="setAmount(age, $event.target.value)"
            />
          </li>
        </ul>
        <div class="mt-3 flex flex-wrap gap-2">
          <AppButton variant="secondary" size="sm" :disabled="ages[ages.length - 1] >= PENSION_AGES.max" @click="extra += 1">{{ t('firePensions.addAge') }}</AppButton>
          <AppButton v-if="Object.keys(pensions).length" variant="secondary" size="sm" @click="clearAll">{{ t('firePensions.clear') }}</AppButton>
        </div>
      </fieldset>
      <div class="grid content-start gap-4 sm:grid-cols-3">
        <div>
          <label for="fire-depart" class="block text-sm text-ink-2">{{ t('firePensions.start') }}</label>
          <input id="fire-depart" type="month" :value="start" :class="[INPUT, 'mt-1 w-full']" aria-describedby="fire-depart-aide" @change="setStart($event.target.value)" />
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
            :class="[INPUT, 'mt-1 w-full']"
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
            :class="[INPUT, 'mt-1 w-full']"
            aria-describedby="fire-horizon-aide"
            @change="setNumber('pensionHorizon', $event.target.value, 1)"
          />
          <p id="fire-horizon-aide" class="mt-1 text-xs text-ink-3">{{ t('firePensions.horizonHint', { age: PENSION_DEFAULTS.horizon }) }}</p>
        </div>
      </div>
    </div>

    <p v-if="!data" class="border-t border-line px-4 py-4 text-sm text-ink-2 sm:px-6">{{ start ? t('firePensions.needAmounts') : t('firePensions.needStart') }}</p>
    <template v-else>
      <div v-if="isChartVisible('models-fire-pensions')" class="border-t border-line p-4 sm:p-6">
        <p class="text-sm font-medium text-ink">{{ t('firePensions.chart.title') }}</p>
        <p class="mt-1 text-sm text-ink-3">{{ t('firePensions.chart.lead', { rate: formatDecimal(yieldRate) }) }}</p>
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
      <div class="overflow-x-auto border-t border-line">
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
      <p class="border-t border-line px-4 py-3 text-xs text-ink-3 sm:px-6">{{ t('firePensions.table.note') }}</p>
    </template>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../ui/AppButton.vue'
import BaseChart from '../charts/BaseChart.vue'
import { useTheme } from '../../composables/useTheme.js'
import { firePensionsOption, pensionColors } from '../../lib/charts/firePensions.js'
import { PENSION_DEFAULTS, pensionCurves } from '../../lib/firePensions.js'
import { PENSION_AGES, fireSettings, updateFire } from '../../lib/fireSettings.js'
import { currencyLabel, formatAmount, formatDecimal, formatMonthKey } from '../../lib/format.js'
import { isChartVisible } from '../../lib/hiddenCharts.js'
import { chartInk, seriesColor } from '../../lib/palette.js'

const props = defineProps({
  birthYear: { type: Number, default: null },
  pensionAge: { type: Number, required: true }, // âge de la retraite de Tes hypothèses : premier âge proposé
})

const { t } = useI18n()
const theme = useTheme()

const INPUT = 'rounded-lg border border-line-strong bg-paper px-3 py-2 tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
/** Âges proposés : sept à partir de l'âge de la retraite (comme info-retraite.fr), plus ceux déjà remplis. */
const SHOWN = 7

const pensions = computed(() => fireSettings.value.pensions ?? {})
const extra = ref(0)
const ages = computed(() => {
  const saved = Object.keys(pensions.value).map(Number)
  const first = Math.min(props.pensionAge, ...saved)
  const last = Math.min(PENSION_AGES.max, Math.max(first + SHOWN - 1, ...saved) + extra.value)
  return Array.from({ length: last - first + 1 }, (_, i) => first + i)
})
const filled = computed(() => Object.keys(pensions.value).map(Number).filter((age) => pensions.value[age] > 0))
const firstAge = computed(() => (filled.value.length ? Math.min(...filled.value) : props.pensionAge))
// Premier départ : celui réglé, sinon janvier de l'année où tu as cet âge
const start = computed(() => fireSettings.value.pensionStart ?? (props.birthYear ? `${props.birthYear + firstAge.value}-01` : ''))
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

function setAmount(age, raw) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  const next = { ...pensions.value }
  if (text === '' || !Number.isFinite(value) || value <= 0) delete next[age]
  else next[age] = Math.min(1e7, Math.round(value))
  updateFire({ pensions: next })
}
function clearAll() {
  updateFire({ pensions: null, pensionStart: null })
}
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
