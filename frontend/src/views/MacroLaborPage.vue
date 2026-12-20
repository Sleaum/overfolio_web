<!--
  Page « Labor » de la rubrique Macro (/macro/labor, menu à gauche : MacroLayout.vue) : l'emploi et la croissance,
  zone par zone.
  - un tableau des derniers chiffres : taux de chômage et sa variation sur un an, règle de Sahm (alerte à 0,5 point),
    croissance du PIB sur un an ; la Chine et la Thaïlande en annuel (Banque mondiale) ;
  - trois graphiques : chômage, règle de Sahm (seuil de 0,5 point), croissance du PIB (trimestres, trait à 0) ;
  - ce que ça veut dire pour toi : les mois de dépenses que couvrent tes liquidités (comme Budget), selon l'alerte.
  Données : GET /api/macro/ (OCDE, Banque mondiale ; lib/macroBoard.js : sahmPoints). Tables portfolio et budget pour
  les mois couverts (lib/budgetSavings.js).
-->
<template>
  <MacroPage :menu="MENU_NAMES.mac_labor" :title="t('macroBoard.labor.title')" :lead="t('macroBoard.labor.lead')" :state="state" :sources="['oecd', 'worldbank']" :limits="tList('macroBoard.labor.limits')">
    <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-emploi-derniers">
      <header class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-emploi-derniers" class="text-h3 text-ink">{{ t('macroBoard.rates.latestTitle') }}</h2>
        <p class="mt-1 max-w-3xl text-ink-2">{{ t('macroBoard.labor.latestNote') }}</p>
      </header>
      <div class="overflow-x-auto p-4 sm:p-6">
        <table class="w-full min-w-[720px] text-left text-sm">
          <thead class="border-b border-line text-ink-2">
            <tr>
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('macroBoard.zone') }}</th>
              <th v-for="column in COLUMNS" :key="column" scope="col" class="py-2 pr-4 text-right font-medium last:pr-0">{{ t(`macroBoard.labor.columns.${column}`) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in latestRows" :key="row.zone" class="border-b border-line last:border-0">
              <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ row.name }}</th>
              <td class="py-2 pr-4 text-right font-semibold tabular-nums text-ink" :title="row.unemployment ? periodLabel(row.unemployment.period, row.unemploymentFreq) : ''">{{ row.unemployment ? formatRate(row.unemployment.value) : '–' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ row.unemployment ? formatPoints(row.unemployment.change) : '–' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums" :class="row.alert ? 'font-semibold text-danger' : 'text-ink'">{{ row.sahm ? formatPoints(row.sahm[1]) : '–' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ row.growth ? periodLabel(row.growth[0], row.growthFreq) : '–' }}</td>
              <td class="py-2 text-right tabular-nums" :class="row.growth && row.growth[1] < 0 ? 'text-danger' : 'text-ink'">{{ row.growth ? formatRate(row.growth[1]) : '–' }}</td>
            </tr>
          </tbody>
        </table>
        <p class="mt-4 text-sm text-ink-3">{{ t('macroBoard.labor.annualNote', { world: worldText }) }}</p>
      </div>
    </section>

    <MacroChartCard id="macro-labor-unemployment" :title="t('macroBoard.labor.unemploymentTitle')" :note="t('macroBoard.labor.unemploymentNote')" :lines="lines('unemployment', MONTHLY_ZONES)" :missing="missing('unemployment', MONTHLY_ZONES)" />
    <MacroChartCard id="macro-labor-sahm" :title="t('macroBoard.labor.sahmTitle')" :note="t('macroBoard.labor.sahmNote')" :lines="sahmLines" :missing="sahmMissing" :reference="threshold" unit="points" zero />
    <MacroChartCard id="macro-labor-growth" :title="t('macroBoard.labor.growthTitle')" :note="t('macroBoard.labor.growthNote')" :lines="lines('growth', GROWTH_ZONES)" :missing="missing('growth', GROWTH_ZONES)" freq="Q" zero />

    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-emploi-toi">
      <h2 id="titre-emploi-toi" class="text-h3 text-ink">{{ t('macroBoard.rates.forYouTitle') }}</h2>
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
import { budgetSavings, liquidAssets, monthsCovered } from '../lib/budgetSavings.js'
import { formatDecimal } from '../lib/format.js'
import { formatPoints, formatRate, latestPoint, periodLabel, SAHM_THRESHOLD, sahmPoints, since, span, spanStart, useMacroSeries, yearChange, ZONES } from '../lib/macroBoard.js'

const { t } = useI18n()

const state = useMacroSeries(['unemployment', 'unemployment_annual', 'growth', 'growth_annual'])
const portfolio = useTable('portfolio')
const budget = useTable('budget')

const MONTHLY_ZONES = ['EA', 'FR', 'US']
const GROWTH_ZONES = ['EA', 'FR', 'US', 'CN']
const COLUMNS = ['unemployment', 'change', 'sahm', 'growthPeriod', 'growth']

const threshold = computed(() => ({ value: SAHM_THRESHOLD, label: t('macroBoard.labor.threshold') }))
const zoneName = (zone) => t(`macroBoard.zones.${zone}`)
const pointsOf = (key, zone) => state.series[key]?.points?.[zone] ?? []

function lines(key, zones) {
  const start = spanStart(span.value)
  return zones.map((zone) => ({ zone, name: zoneName(zone), points: since(pointsOf(key, zone), start) })).filter((line) => line.points.length)
}
const missing = (key, zones) => zones.filter((zone) => !pointsOf(key, zone).length).map(zoneName)

const sahmOf = (zone) => sahmPoints(pointsOf('unemployment', zone))
const sahmLines = computed(() => {
  const start = spanStart(span.value)
  return MONTHLY_ZONES.map((zone) => ({ zone, name: zoneName(zone), points: since(sahmOf(zone), start) })).filter((line) => line.points.length)
})
const sahmMissing = computed(() => MONTHLY_ZONES.filter((zone) => !sahmOf(zone).length).map(zoneName))

/** Série annuelle : dernière valeur et écart avec l'année d'avant. */
function annualChange(points) {
  const last = latestPoint(points)
  if (!last) return null
  const before = points.length > 1 ? points[points.length - 2] : null
  return { period: last[0], value: last[1], change: before ? last[1] - before[1] : null }
}

const latestRows = computed(() =>
  ZONES.map((zone) => {
    const monthly = pointsOf('unemployment', zone)
    const quarterly = pointsOf('growth', zone)
    const sahm = latestPoint(sahmOf(zone))
    return {
      zone,
      name: zoneName(zone),
      unemployment: monthly.length ? yearChange(monthly) : annualChange(pointsOf('unemployment_annual', zone)),
      unemploymentFreq: monthly.length ? 'M' : 'A',
      sahm,
      alert: sahm !== null && sahm[1] >= SAHM_THRESHOLD,
      growth: latestPoint(quarterly.length ? quarterly : pointsOf('growth_annual', zone)),
      growthFreq: quarterly.length ? 'Q' : 'A',
    }
  }),
)

const worldText = computed(() => {
  const unemployment = latestPoint(pointsOf('unemployment_annual', 'WLD'))
  const growth = latestPoint(pointsOf('growth_annual', 'WLD'))
  if (!unemployment || !growth) return ''
  return t('macroBoard.labor.world', { unemployment: formatRate(unemployment[1]), growth: formatRate(growth[1]), year: periodLabel(growth[0], 'A') })
})

// Ce que ça veut dire pour toi : l'alerte de Sahm, puis les mois de dépenses que couvrent tes liquidités
const forYou = computed(() => {
  const out = []
  const alerts = latestRows.value.filter((row) => row.alert).map((row) => row.name)
  out.push(alerts.length ? t('macroBoard.labor.forYou.alert', { zones: alerts.join(', ') }) : t('macroBoard.labor.forYou.calm'))
  let months = null
  try {
    const month = budget.data.value ? budgetSavings(budget.data.value) : null
    months = month ? monthsCovered(liquidAssets(portfolio.data.value), month.expenses) : null
  } catch {
    months = null // budget illisible : la phrase des mois couverts n'est pas dite
  }
  if (months !== null) {
    const key = months < 3 ? 'cushionLow' : months < 6 ? 'cushionMid' : 'cushionHigh'
    out.push(t(`macroBoard.labor.forYou.${key}`, { months: formatDecimal(months), budget: MENU_NAMES.budget }))
  } else {
    out.push(t('macroBoard.labor.forYou.cushionUnknown', { budget: MENU_NAMES.budget }))
  }
  return out
})
</script>
