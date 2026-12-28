<!--
  Your plan, carte Retraite (sous PensionTable.vue) : une simulation pour choisir l'âge de départ, qui ne change pas le
  plan. « Ce que tu toucherais au total, mois après mois », d'après tes
  estimations d'info-retraite.fr, saisies dans le tableau au-dessus (profil fire : pensions, pensionYield,
  pensionHorizon). Le graphique (lib/charts/firePensions.js) : mois par mois, le total touché depuis chaque âge de départ
  (trait plein) et ce total placé au fur et à mesure au rendement choisi (pointillés). Au-dessus, une case à cocher par
  âge : tous affichés au départ, les âges décochés sont gardés sur ton compte (pensionHidden). Deux
  âges cochés : l'âge où leurs courbes se croisent, sur le graphique et dans une phrase dessous.
-->
<template>
  <section v-if="isChartVisible('models-fire-pensions')" aria-labelledby="titre-cumul-pensions" class="border-t border-line pt-4" data-testid="fire-pensions">
    <h3 id="titre-cumul-pensions" class="text-sm font-semibold text-ink">{{ t('firePensions.title') }}</h3>
    <p class="mt-1 text-sm text-ink-2" data-testid="fire-pensions-lead">{{ t('firePensions.lead') }}</p>
    <div class="mt-4 grid gap-4 sm:grid-cols-2">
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

    <p v-if="!data" class="mt-4 rounded-lg bg-wash p-4 text-sm text-ink-2">{{ start ? t('firePensions.needAmounts') : t('firePensions.needStart') }}</p>
    <template v-else>
      <div class="mt-4">
        <h4 class="text-sm font-semibold text-ink">{{ t('firePensions.chart.title') }}</h4>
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
        <p v-if="crossingText" class="mt-2 text-sm text-ink-2" data-testid="fire-pensions-crossing">{{ crossingText }}</p>
        <p class="mt-1 text-xs text-ink-3">{{ t('firePensions.crossing.note') }}</p>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../charts/BaseChart.vue'
import { useTheme } from '../../composables/useTheme.js'
import { ageText, firePensionsOption, pensionColors, pensionCrossings } from '../../lib/charts/firePensions.js'
import { PENSION_DEFAULTS, pensionCurves } from '../../lib/firePensions.js'
import { fireSettings, updateFire } from '../../lib/fireSettings.js'
import { formatDecimal } from '../../lib/format.js'
import { isChartVisible } from '../../lib/hiddenCharts.js'
import { retirement } from '../../lib/lifePlan.js'
import { chartInk, seriesColor } from '../../lib/palette.js'

const { t } = useI18n()
const theme = useTheme()

const INPUT = 'rounded-lg border border-line-strong bg-paper px-3 py-2 tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const pensions = computed(() => fireSettings.value.pensions ?? {})
const filled = computed(() => Object.keys(pensions.value).map(Number).filter((age) => pensions.value[age] > 0).sort((a, b) => a - b))
const firstAge = computed(() => (filled.value.length ? Math.min(...filled.value) : retirement(fireSettings.value).age))
// Premier départ : janvier de l'année où tu as cet âge
const start = computed(() => fireSettings.value.birthYear ? `${fireSettings.value.birthYear + firstAge.value}-01` : '')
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

/** Sous le graphique : l'âge où le départ tardif rattrape l'autre, ou l'invitation à ne cocher que deux âges. */
const crossingText = computed(() => {
  if (!data.value || data.value.curves.length < 2 || !shownCount.value) return ''
  const crossings = pensionCrossings(data.value, hidden.value)
  if (!crossings) return t('firePensions.crossing.pickTwo')
  const at = (crossing) => (crossing ? t('firePensions.crossing.at', { age: ageText(crossing.age) }) : t('firePensions.crossing.never', { age: horizon.value }))
  const [early, late] = crossings.ages
  return t('firePensions.crossing.text', { early, late, total: at(crossings.total), invested: at(crossings.invested) })
})

/* ---------- Réglages (profil fire) ---------- */

function setNumber(key, raw, step) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  if (text === '' || !Number.isFinite(value)) return updateFire({ [key]: null })
  const limits = key === 'pensionYield' ? [-5, 20] : [60, 120]
  updateFire({ [key]: Math.min(limits[1], Math.max(limits[0], Math.round(value / step) * step)) })
}
</script>
