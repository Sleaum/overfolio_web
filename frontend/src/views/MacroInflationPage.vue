<!--
  Page « Inflation » de la rubrique Macro (/macro/inflation, menu à gauche : MacroLayout.vue) : la hausse des prix
  sur un an, zone par zone.
  - un tableau des derniers chiffres : inflation, sa variation sur un an, inflation sous-jacente (hors énergie et
    alimentation), moyenne sur 10 ans, taux directeur réel (taux directeur moins inflation) ; la Thaïlande en annuel ;
  - trois graphiques : inflation (repère : la cible de 2 %), inflation sous-jacente, taux directeurs réels ;
  - ce qu'elle veut dire pour toi : ce que coûte l'inflation à tes liquidités (portfolio, devise d'affichage), ton
    hypothèse d'inflation de FIRE face à la moyenne des 10 dernières années, le temps pour que les prix doublent.
  Données : GET /api/macro/ (OCDE pour les États-Unis et la Chine, Eurostat pour la zone euro et la France, Banque
  mondiale pour la Thaïlande ; lib/macroBoard.js). Montants avec formatAmount (masqués par Privacy).
-->
<template>
  <MacroPage :menu="MENU_NAMES.mac_inflation" :title="t('macroBoard.inflation.title')" :lead="t('macroBoard.inflation.lead')" :state="state" :sources="['eurostat', 'oecd', 'worldbank', 'bis']" :limits="tList('macroBoard.inflation.limits')">
    <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-inflation-derniers">
      <header class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-inflation-derniers" class="text-h3 text-ink">{{ t('macroBoard.rates.latestTitle') }}</h2>
        <p class="mt-1 max-w-3xl text-ink-2">{{ t('macroBoard.inflation.latestNote') }}</p>
      </header>
      <div class="overflow-x-auto p-4 sm:p-6">
        <table class="w-full min-w-[720px] text-left text-sm">
          <thead class="border-b border-line text-ink-2">
            <tr>
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('macroBoard.zone') }}</th>
              <th v-for="column in COLUMNS" :key="column" scope="col" class="py-2 pr-4 text-right font-medium last:pr-0">{{ t(`macroBoard.inflation.columns.${column}`) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in latestRows" :key="row.zone" class="border-b border-line last:border-0">
              <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ row.name }}</th>
              <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ row.headline ? periodLabel(row.headline.period, row.freq) : '–' }}</td>
              <td class="py-2 pr-4 text-right font-semibold tabular-nums text-ink">{{ row.headline ? formatRate(row.headline.value) : '–' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ row.headline ? formatPoints(row.headline.change) : '–' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ row.core ? formatRate(row.core[1]) : '–' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ formatRate(row.average) }}</td>
              <td class="py-2 text-right tabular-nums" :class="row.real !== null && row.real < 0 ? 'text-danger' : 'text-ink'">{{ row.real === null ? '–' : formatPoints(row.real) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="mt-4 text-sm text-ink-3">{{ t('macroBoard.inflation.thailandNote', { world: worldText }) }}</p>
      </div>
    </section>

    <MacroChartCard id="macro-inflation-headline" :title="t('macroBoard.inflation.headlineTitle')" :note="t('macroBoard.inflation.headlineNote')" :lines="lines('inflation', MONTHLY_ZONES)" :missing="missing('inflation', MONTHLY_ZONES)" :reference="target" zero />
    <MacroChartCard id="macro-inflation-core" :title="t('macroBoard.inflation.coreTitle')" :note="t('macroBoard.inflation.coreNote')" :lines="lines('inflation_core', MONTHLY_ZONES)" :missing="missing('inflation_core', MONTHLY_ZONES)" :reference="target" />
    <MacroChartCard id="macro-inflation-real" :title="t('macroBoard.inflation.realTitle')" :note="t('macroBoard.inflation.realNote')" :lines="realLines" :missing="realMissing" zero />

    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-inflation-toi">
      <h2 id="titre-inflation-toi" class="text-h3 text-ink">{{ t('macroBoard.rates.forYouTitle') }}</h2>
      <ul class="mt-3 list-disc space-y-2 pl-5 text-ink-2">
        <li v-for="line in forYou" :key="line">{{ line }}</li>
      </ul>
    </section>
  </MacroPage>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import MacroChartCard from '../components/macro/MacroChartCard.vue'
import MacroPage from '../components/macro/MacroPage.vue'
import { useTable } from '../composables/useTable.js'
import { tList } from '../i18n/index.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { liquidAssets } from '../lib/budgetSavings.js'
import { displayCurrency } from '../lib/displayCurrency.js'
import { FIRE_DEFAULTS } from '../lib/fire.js'
import { fireSettings } from '../lib/fireSettings.js'
import { formatAmount, formatNumber } from '../lib/format.js'
import {
  averageOfLast,
  doublingYears,
  formatPoints,
  formatRate,
  latestPoint,
  periodLabel,
  since,
  span,
  spanStart,
  spreadPoints,
  useMacroSeries,
  yearChange,
  zoneOfCurrency,
  ZONES,
} from '../lib/macroBoard.js'

const { t } = useI18n()

const state = useMacroSeries(['inflation', 'inflation_core', 'inflation_annual', 'policy_rate'])
const portfolio = useTable('portfolio')

// Zones des séries mensuelles ; la Thaïlande n'a qu'une valeur par an (Banque mondiale)
const MONTHLY_ZONES = ['EA', 'FR', 'US', 'CN']
const REAL_ZONES = ['EA', 'FR', 'US', 'CN']
const COLUMNS = ['period', 'headline', 'change', 'core', 'average', 'real']
const TARGET = 2 // cible d'inflation de la BCE et de la Réserve fédérale, en %

const target = computed(() => ({ value: TARGET, label: t('macroBoard.inflation.target') }))
const zoneName = (zone) => t(`macroBoard.zones.${zone}`)
const pointsOf = (key, zone) => state.series[key]?.points?.[zone] ?? []

function lines(key, zones) {
  const start = spanStart(span.value)
  return zones.map((zone) => ({ zone, name: zoneName(zone), points: since(pointsOf(key, zone), start) })).filter((line) => line.points.length)
}
const missing = (key, zones) => zones.filter((zone) => !pointsOf(key, zone).length).map(zoneName)

// Taux directeur réel : taux directeur moins inflation du même mois (France : le taux de la BCE, l'inflation française)
const realOf = (zone) => spreadPoints(pointsOf('policy_rate', zone === 'FR' ? 'EA' : zone), pointsOf('inflation', zone))
const realLines = computed(() => {
  const start = spanStart(span.value)
  return REAL_ZONES.map((zone) => ({ zone, name: zoneName(zone), points: since(realOf(zone), start) })).filter((line) => line.points.length)
})
const realMissing = computed(() => REAL_ZONES.filter((zone) => !realOf(zone).length).map(zoneName))

/** Inflation d'une zone : mensuelle, sinon annuelle ; { points, freq, monthly }. */
function inflationOf(zone) {
  const monthly = pointsOf('inflation', zone)
  return monthly.length ? { points: monthly, freq: 'M', monthly: true } : { points: pointsOf('inflation_annual', zone), freq: 'A', monthly: false }
}

const latestRows = computed(() =>
  ZONES.map((zone) => {
    const { points, freq, monthly } = inflationOf(zone)
    const headline = monthly ? yearChange(points) : annualChange(points)
    const real = monthly ? latestPoint(realOf(zone)) : null
    return {
      zone,
      name: zoneName(zone),
      freq,
      headline,
      core: latestPoint(pointsOf('inflation_core', zone)),
      average: averageOfLast(points, monthly ? 120 : 10),
      real: real ? real[1] : null,
    }
  }),
)

/** Série annuelle : dernière valeur et écart avec l'année d'avant. */
function annualChange(points) {
  const last = latestPoint(points)
  if (!last) return null
  const before = points.length > 1 ? points[points.length - 2] : null
  return { period: last[0], value: last[1], change: before ? last[1] - before[1] : null }
}

const worldText = computed(() => {
  const world = latestPoint(pointsOf('inflation_annual', 'WLD'))
  return world ? t('macroBoard.inflation.world', { rate: formatRate(world[1]), year: periodLabel(world[0], 'A') }) : ''
})

// Ce que l'inflation veut dire pour toi
const forYou = computed(() => {
  const out = []
  const zone = zoneOfCurrency(displayCurrency.value)
  const { points, monthly } = inflationOf(zone)
  const last = latestPoint(points)
  if (!last) return [t('macroBoard.inflation.forYou.none')]
  const rate = last[1]
  const cash = liquidAssets(portfolio.data.value)
  if (cash && cash > 0 && rate > 0) {
    out.push(t('macroBoard.inflation.forYou.cash', { cash: formatAmount(cash), loss: formatAmount((cash * rate) / 100), rate: formatRate(rate), zone: zoneName(zone) }))
  }
  const average = averageOfLast(points, monthly ? 120 : 10)
  const mine = fireSettings.value?.inflation ?? FIRE_DEFAULTS.inflation
  if (average !== null) {
    const key = mine < average - 0.5 ? 'fireLow' : mine > average + 0.5 ? 'fireHigh' : 'fireClose'
    out.push(t(`macroBoard.inflation.forYou.${key}`, { mine: formatRate(mine), average: formatRate(average), zone: zoneName(zone), fire: MENU_NAMES.fire }))
  }
  const years = doublingYears(rate)
  if (years !== null) out.push(t('macroBoard.inflation.forYou.doubling', { rate: formatRate(rate), years: formatNumber(Math.round(years)) }))
  return out
})
</script>
