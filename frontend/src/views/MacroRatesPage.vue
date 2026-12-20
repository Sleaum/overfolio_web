<!--
  Page « Rates » de la rubrique Macro (/macro/rates, menu à gauche : MacroLayout.vue) : où en sont les taux d'intérêt,
  zone par zone (zone euro, France, États-Unis, Chine, Thaïlande).
  - un tableau des derniers chiffres : taux directeur (et sa variation sur un an), taux au jour le jour, à 3 mois,
    à 10 ans, et la pente de la courbe (10 ans moins 3 mois) ;
  - trois graphiques : taux directeurs, taux à 10 ans, pente de la courbe (sous 0 : courbe inversée) ;
  - ce que ces chiffres veulent dire pour ton épargne et tes obligations.
  Données : GET /api/macro/ (BRI pour les taux directeurs, OCDE pour les taux de marché ; lib/macroBoard.js),
  graphiques : lib/charts/macroBoard.js (components/macro/MacroChartCard.vue).
-->
<template>
  <MacroPage :menu="MENU_NAMES.mac_rates" :title="t('macroBoard.rates.title')" :lead="t('macroBoard.rates.lead')" :state="state" :sources="['bis', 'oecd']" :limits="tList('macroBoard.rates.limits')">
    <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-taux-derniers">
      <header class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-taux-derniers" class="text-h3 text-ink">{{ t('macroBoard.rates.latestTitle') }}</h2>
        <p class="mt-1 max-w-3xl text-ink-2">{{ t('macroBoard.rates.latestNote') }}</p>
      </header>
      <div class="overflow-x-auto p-4 sm:p-6">
        <table class="w-full min-w-[720px] text-left text-sm">
          <thead class="border-b border-line text-ink-2">
            <tr>
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('macroBoard.zone') }}</th>
              <th v-for="column in COLUMNS" :key="column" scope="col" class="py-2 pr-4 text-right font-medium last:pr-0">{{ t(`macroBoard.rates.columns.${column}`) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in latestRows" :key="row.zone" class="border-b border-line last:border-0">
              <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ row.name }}</th>
              <td class="py-2 pr-4 text-right tabular-nums text-ink" :title="row.policy ? periodLabel(row.policy.period) : ''">{{ row.policy ? formatRate(row.policy.value) : '–' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ row.policy ? formatPoints(row.policy.change) : '–' }}</td>
              <td v-for="key in MARKET" :key="key" class="py-2 pr-4 text-right tabular-nums text-ink" :title="row[key] ? periodLabel(row[key][0]) : ''">{{ row[key] ? formatRate(row[key][1]) : '–' }}</td>
              <td class="py-2 text-right font-semibold tabular-nums" :class="row.slope && row.slope[1] < 0 ? 'text-danger' : 'text-ink'">{{ row.slope ? formatPoints(row.slope[1]) : '–' }}</td>
            </tr>
          </tbody>
        </table>
        <p class="mt-4 text-sm text-ink-3">{{ t('macroBoard.rates.franceNote') }}</p>
      </div>
    </section>

    <MacroChartCard id="macro-rates-policy" :title="t('macroBoard.rates.policyTitle')" :note="t('macroBoard.rates.policyNote')" :lines="lines('policy_rate', POLICY_ZONES)" :missing="missing('policy_rate', POLICY_ZONES)" />
    <MacroChartCard id="macro-rates-long" :title="t('macroBoard.rates.longTitle')" :note="t('macroBoard.rates.longNote')" :lines="lines('rate_10y', MARKET_ZONES)" :missing="missing('rate_10y', MARKET_ZONES)" />
    <MacroChartCard id="macro-rates-slope" :title="t('macroBoard.rates.slopeTitle')" :note="t('macroBoard.rates.slopeNote')" :lines="slopeLines" :missing="slopeMissing" unit="points" zero />

    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-taux-toi">
      <h2 id="titre-taux-toi" class="text-h3 text-ink">{{ t('macroBoard.rates.forYouTitle') }}</h2>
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
import { tList } from '../i18n/index.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { formatPoints, formatRate, latestPoint, periodLabel, since, span, spanStart, spreadPoints, useMacroSeries, yearChange, ZONES } from '../lib/macroBoard.js'

const { t } = useI18n()

const SERIES = ['policy_rate', 'rate_overnight', 'rate_3m', 'rate_10y']
const state = useMacroSeries(SERIES)

// Zones de chaque indicateur : la France n'a pas de taux directeur à elle (celui de la BCE), la Thaïlande pas de
// taux de marché à l'OCDE
const POLICY_ZONES = ['EA', 'US', 'CN', 'TH']
const MARKET_ZONES = ['EA', 'FR', 'US', 'CN']
const MARKET = ['rate_overnight', 'rate_3m', 'rate_10y']
const COLUMNS = ['policy', 'policyChange', 'overnight', 'short', 'long', 'slope']

const zoneName = (zone) => t(`macroBoard.zones.${zone}`)
const pointsOf = (key, zone) => state.series[key]?.points?.[zone] ?? []

/** Courbes de `key` sur la période choisie, pour les zones qui ont des valeurs. */
function lines(key, zones) {
  const start = spanStart(span.value)
  return zones
    .map((zone) => ({ zone, name: zoneName(zone), points: since(pointsOf(key, zone), start) }))
    .filter((line) => line.points.length)
}
const missing = (key, zones) => zones.filter((zone) => !pointsOf(key, zone).length).map(zoneName)

const slopeOf = (zone) => spreadPoints(pointsOf('rate_10y', zone), pointsOf('rate_3m', zone))
const slopeLines = computed(() => {
  const start = spanStart(span.value)
  return MARKET_ZONES.map((zone) => ({ zone, name: zoneName(zone), points: since(slopeOf(zone), start) })).filter((line) => line.points.length)
})
const slopeMissing = computed(() => MARKET_ZONES.filter((zone) => !slopeOf(zone).length).map(zoneName))

const latestRows = computed(() =>
  ZONES.map((zone) => ({
    zone,
    name: zoneName(zone),
    // France : le taux directeur de la BCE
    policy: yearChange(pointsOf('policy_rate', zone === 'FR' ? 'EA' : zone)),
    ...Object.fromEntries(MARKET.map((key) => [key, latestPoint(pointsOf(key, zone))])),
    slope: latestPoint(slopeOf(zone)),
  })),
)

// Ce que ces chiffres veulent dire pour toi : épargne sans risque, courbe inversée, obligations
const forYou = computed(() => {
  const out = []
  const overnight = latestPoint(pointsOf('rate_overnight', 'EA'))
  if (overnight) out.push(t('macroBoard.rates.forYou.cash', { rate: formatRate(overnight[1]), month: periodLabel(overnight[0]) }))
  const inverted = MARKET_ZONES.filter((zone) => (latestPoint(slopeOf(zone))?.[1] ?? 0) < 0).map(zoneName)
  out.push(inverted.length ? t('macroBoard.rates.forYou.inverted', { zones: inverted.join(', ') }) : t('macroBoard.rates.forYou.notInverted'))
  const fr = latestPoint(pointsOf('rate_10y', 'FR'))
  const us = latestPoint(pointsOf('rate_10y', 'US'))
  if (fr && us) out.push(t('macroBoard.rates.forYou.bonds', { fr: formatRate(fr[1]), us: formatRate(us[1]) }))
  return out
})
</script>
