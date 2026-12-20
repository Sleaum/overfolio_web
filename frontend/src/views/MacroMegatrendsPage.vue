<!--
  Page « Megatrends » de la rubrique Macro (/macro/megatrends, menu à gauche : MacroLayout.vue) : les tendances
  lentes qui pèsent sur les décennies à venir, de 1960 à 2050, sans choix de période.
  - démographie : population aujourd'hui et en 2050, personnes âgées pour 100 personnes en âge de travailler
    (Banque mondiale, projections d'après les Nations unies) ; deux graphiques : population ramenée à 100 en 2000,
    rapport de dépendance des personnes âgées ;
  - poids dans l'économie mondiale (FMI, part du PIB mondial en parité de pouvoir d'achat) et dette publique (FMI) ;
  - tes actions face au poids de chaque zone dans le PIB mondial en dollars (lib/macroExposure.js : equityExposure,
    gdpShares ; ETF répartis selon leur indice comme Strategy).
  Données : GET /api/macro/ (Banque mondiale, FMI ; lib/macroBoard.js). Montants avec formatAmount (Privacy).
-->
<template>
  <MacroPage :menu="MENU_NAMES.mac_megatrends" :title="t('macroBoard.megatrends.title')" :lead="t('macroBoard.megatrends.lead')" :state="state" :sources="['worldbank', 'imf']" :limits="tList('macroBoard.megatrends.limits')" :spans="false">
    <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-demographie">
      <header class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-demographie" class="text-h3 text-ink">{{ t('macroBoard.megatrends.demographyTitle') }}</h2>
        <p class="mt-1 max-w-3xl text-ink-2">{{ t('macroBoard.megatrends.demographyNote', { now: NOW, later: LATER }) }}</p>
      </header>
      <div class="overflow-x-auto p-4 sm:p-6">
        <table class="w-full min-w-[640px] text-left text-sm">
          <thead class="border-b border-line text-ink-2">
            <tr>
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('macroBoard.zone') }}</th>
              <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('macroBoard.megatrends.columns.population', { year: NOW }) }}</th>
              <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('macroBoard.megatrends.columns.population', { year: LATER }) }}</th>
              <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('macroBoard.megatrends.columns.change') }}</th>
              <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('macroBoard.megatrends.columns.ratio', { year: NOW }) }}</th>
              <th scope="col" class="py-2 text-right font-medium">{{ t('macroBoard.megatrends.columns.ratio', { year: LATER }) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in demographyRows" :key="row.zone" class="border-b border-line last:border-0">
              <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ row.name }}</th>
              <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ people(row.now) }}</td>
              <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ people(row.later) }}</td>
              <td class="py-2 pr-4 text-right tabular-nums" :class="(row.change ?? 0) < 0 ? 'text-danger' : 'text-ink'">{{ formatChange(row.change) }}</td>
              <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ formatRatio(row.ratioNow) }}</td>
              <td class="py-2 text-right font-semibold tabular-nums text-ink">{{ formatRatio(row.ratioLater) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <MacroChartCard id="macro-megatrends-population" :title="t('macroBoard.megatrends.populationTitle')" :note="t('macroBoard.megatrends.populationNote')" :lines="populationLines" freq="A" unit="index" />
    <MacroChartCard id="macro-megatrends-ageing" :title="t('macroBoard.megatrends.ageingTitle')" :note="t('macroBoard.megatrends.ageingNote')" :lines="lines('old_age_ratio', WITH_WORLD)" freq="A" unit="index" />
    <MacroChartCard id="macro-megatrends-weight" :title="t('macroBoard.megatrends.weightTitle')" :note="t('macroBoard.megatrends.weightNote')" :lines="lines('gdp_share_ppp', ZONES)" :missing="missing('gdp_share_ppp', ZONES)" freq="A" />
    <MacroChartCard id="macro-megatrends-debt" :title="t('macroBoard.megatrends.debtTitle')" :note="t('macroBoard.megatrends.debtNote')" :lines="lines('public_debt', ZONES)" :missing="missing('public_debt', ZONES)" freq="A" :reference="debtMark" />

    <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-exposition">
      <header class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-exposition" class="text-h3 text-ink">{{ t('macroBoard.megatrends.exposureTitle') }}</h2>
        <p class="mt-1 max-w-3xl text-ink-2">{{ exposureNote }}</p>
      </header>
      <div v-if="exposureRows.length" class="overflow-x-auto p-4 sm:p-6">
        <table class="w-full min-w-[560px] text-left text-sm">
          <thead class="border-b border-line text-ink-2">
            <tr>
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('macroBoard.zone') }}</th>
              <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('macroBoard.megatrends.columns.mine') }}</th>
              <th scope="col" class="py-2 pr-4 text-right font-medium">{{ t('macroBoard.megatrends.columns.world', { year: gdp?.year ?? '' }) }}</th>
              <th scope="col" class="py-2 text-right font-medium">{{ t('macroBoard.megatrends.columns.gap') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in exposureRows" :key="row.bucket" class="border-b border-line last:border-0">
              <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ t(`macroBoard.megatrends.buckets.${row.bucket}`) }}</th>
              <td class="py-2 pr-4 text-right tabular-nums text-ink">{{ percent(row.mine) }}</td>
              <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ row.world === null ? '–' : percent(row.world) }}</td>
              <td class="py-2 text-right tabular-nums" :class="row.gap !== null && Math.abs(row.gap) >= 0.1 ? 'font-semibold text-ink' : 'text-ink-2'">{{ row.gap === null ? '–' : formatPoints(row.gap * 100) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="mt-4 text-sm text-ink-3">{{ t('macroBoard.megatrends.exposureHint', { strategy: MENU_NAMES.strategy }) }}</p>
      </div>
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
import { formatAmount, formatChange, formatDecimal, formatNumber, percent } from '../lib/format.js'
import { ensureFunds, knownFunds } from '../lib/knownFunds.js'
import { EXPOSURE_BUCKETS, equityExposure, gdpShares, populationIn } from '../lib/macroExposure.js'
import { formatPoints, rebased, useMacroSeries, ZONES } from '../lib/macroBoard.js'
import { CONTEXT } from '../lib/palette.js'

const { t } = useI18n()

const state = useMacroSeries(['population', 'old_age_ratio', 'gdp_usd', 'gdp_share_ppp', 'public_debt'])
const portfolio = useTable('portfolio')
ensureFunds()

const NOW = new Date().getFullYear()
const LATER = 2050
const WITH_WORLD = [...ZONES, 'WLD']
// Le monde n'est pas une zone : gris de contexte, trait plein
const WORLD_STYLE = { color: CONTEXT, dash: 'solid' }

const debtMark = computed(() => ({ value: 100, label: t('macroBoard.megatrends.debtMark') }))
const zoneName = (zone) => t(`macroBoard.zones.${zone}`)
const pointsOf = (key, zone) => state.series[key]?.points?.[zone] ?? []

function lines(key, zones) {
  return zones
    .map((zone) => ({ zone, name: zoneName(zone), points: pointsOf(key, zone), ...(zone === 'WLD' ? WORLD_STYLE : {}) }))
    .filter((line) => line.points.length)
}
const missing = (key, zones) => zones.filter((zone) => !pointsOf(key, zone).length).map(zoneName)

const populationLines = computed(() =>
  WITH_WORLD.map((zone) => ({ zone, name: zoneName(zone), points: rebased(pointsOf('population', zone), '2000-01-01'), ...(zone === 'WLD' ? WORLD_STYLE : {}) })).filter(
    (line) => line.points.length,
  ),
)

/** Une population : en millions (une décimale sous 100 millions), en milliards au-delà de 10 milliards… « 1 412 M ». */
function people(value) {
  if (value === null) return '–'
  const millions = value / 1e6
  return t('macroBoard.megatrends.millions', { value: millions < 100 ? formatDecimal(millions) : formatNumber(Math.round(millions)) })
}
const formatRatio = (value) => (value === null || value === undefined ? '–' : formatDecimal(value))

const demographyRows = computed(() =>
  WITH_WORLD.map((zone) => {
    const now = populationIn(pointsOf('population', zone), NOW)
    const later = populationIn(pointsOf('population', zone), LATER)
    return {
      zone,
      name: zoneName(zone),
      now,
      later,
      change: now && later ? later / now - 1 : null,
      ratioNow: populationIn(pointsOf('old_age_ratio', zone), NOW),
      ratioLater: populationIn(pointsOf('old_age_ratio', zone), LATER),
    }
  }),
)

// Tes actions face au poids de chaque zone dans le PIB mondial en dollars
const exposure = computed(() => equityExposure(portfolio.data.value, knownFunds.value))
const gdp = computed(() => gdpShares(Object.fromEntries(WITH_WORLD.map((zone) => [zone, pointsOf('gdp_usd', zone)]))))
const exposureRows = computed(() => {
  if (!exposure.value) return []
  return EXPOSURE_BUCKETS.map((bucket) => {
    const mine = exposure.value.shares[bucket]
    const world = gdp.value ? gdp.value.shares[bucket] : null
    return { bucket, mine, world, gap: world === null ? null : mine - world }
  })
})
const exposureNote = computed(() =>
  exposure.value
    ? t('macroBoard.megatrends.exposureNote', { total: formatAmount(exposure.value.total) })
    : t('macroBoard.megatrends.exposureNone', { sheet: MENU_NAMES.sheet }),
)

</script>
