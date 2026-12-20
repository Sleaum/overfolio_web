<!--
  Page « Leading » de la rubrique Macro (/macro/leading, menu à gauche : MacroLayout.vue) : ce qui annonce la suite.
  - le baromètre de récession, zone par zone : quatre signaux (indicateur avancé en contraction, règle de Sahm, courbe
    des taux inversée, confiance des ménages sous 100), un voyant Calme, À surveiller ou Alerte (recessionSignals) ;
  - un tableau : indicateur avancé de l'OCDE, sa variation sur un mois et la phase du cycle (cyclePhase), confiance
    des entreprises et des ménages ;
  - trois graphiques : indicateur avancé, confiance des entreprises, confiance des ménages (repère : 100).
  Données : GET /api/macro/ (OCDE ; pour le baromètre, chômage et taux de Labor et Rates ; lib/macroBoard.js).
-->
<template>
  <MacroPage :menu="MENU_NAMES.mac_leading" :title="t('macroBoard.leading.title')" :lead="t('macroBoard.leading.lead')" :state="state" :sources="['oecd']" :limits="tList('macroBoard.leading.limits')">
    <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-barometre">
      <header class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-barometre" class="text-h3 text-ink">{{ t('macroBoard.leading.barometerTitle') }}</h2>
        <p class="mt-1 max-w-3xl text-ink-2">{{ t('macroBoard.leading.barometerNote') }}</p>
      </header>
      <ul class="grid gap-4 p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-4">
        <li v-for="item in barometer" :key="item.zone" class="rounded-lg border border-line p-4" :data-testid="`macro-barometer-${item.zone}`">
          <div class="flex items-center gap-2">
            <span class="h-2.5 w-2.5 shrink-0 rounded-full" :class="DOT[item.level]" aria-hidden="true"></span>
            <h3 class="font-semibold text-ink">{{ item.name }}</h3>
            <span class="ml-auto text-xs font-medium" :class="TEXT[item.level]">{{ t(`macroBoard.leading.levels.${item.level}`) }}</span>
          </div>
          <ul class="mt-3 space-y-1 text-sm">
            <li v-for="signal in item.signals" :key="signal.key" class="flex items-start gap-2">
              <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full" :class="signal.on === null ? 'bg-line-strong' : signal.on ? 'bg-danger' : 'bg-success'" aria-hidden="true"></span>
              <span :class="signal.on ? 'text-ink' : 'text-ink-2'">{{ t(`macroBoard.leading.signals.${signal.key}`) }}<span class="sr-only"> : {{ t(`macroBoard.leading.signalStates.${signal.on === null ? 'unknown' : signal.on ? 'on' : 'off'}`) }}</span></span>
            </li>
          </ul>
        </li>
      </ul>
    </section>

    <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-avances-derniers">
      <header class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-avances-derniers" class="text-h3 text-ink">{{ t('macroBoard.rates.latestTitle') }}</h2>
        <p class="mt-1 max-w-3xl text-ink-2">{{ t('macroBoard.leading.latestNote') }}</p>
      </header>
      <div class="overflow-x-auto p-4 sm:p-6">
        <table class="w-full min-w-[640px] text-left text-sm">
          <thead class="border-b border-line text-ink-2">
            <tr>
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('macroBoard.zone') }}</th>
              <th v-for="column in COLUMNS" :key="column" scope="col" class="py-2 pr-4 text-right font-medium last:pr-0">{{ t(`macroBoard.leading.columns.${column}`) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in latestRows" :key="row.zone" class="border-b border-line last:border-0">
              <th scope="row" class="py-2 pr-4 font-medium text-ink">{{ row.name }}</th>
              <td class="py-2 pr-4 text-right font-semibold tabular-nums text-ink" :title="row.phase ? periodLabel(row.phase.period) : ''">{{ row.phase ? formatDecimal2(row.phase.value) : '–' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ row.phase ? formatPoints(row.phase.change) : '–' }}</td>
              <td class="py-2 pr-4 text-right text-ink">{{ row.phase ? t(`macroBoard.phases.${row.phase.phase}`) : '–' }}</td>
              <td class="py-2 pr-4 text-right tabular-nums" :class="row.business && row.business[1] < 100 ? 'text-danger' : 'text-ink'">{{ row.business ? formatDecimal2(row.business[1]) : '–' }}</td>
              <td class="py-2 text-right tabular-nums" :class="row.consumer && row.consumer[1] < 100 ? 'text-danger' : 'text-ink'">{{ row.consumer ? formatDecimal2(row.consumer[1]) : '–' }}</td>
            </tr>
          </tbody>
        </table>
        <p class="mt-4 text-sm text-ink-3">{{ t('macroBoard.leading.euroNote') }}</p>
      </div>
    </section>

    <MacroChartCard id="macro-leading-cli" :title="t('macroBoard.leading.cliTitle')" :note="t('macroBoard.leading.cliNote')" :lines="lines('cli')" :missing="missing('cli')" :reference="trend" unit="index" />
    <MacroChartCard id="macro-leading-business" :title="t('macroBoard.leading.businessTitle')" :note="t('macroBoard.leading.businessNote')" :lines="lines('business_confidence')" :missing="missing('business_confidence')" :reference="trend" unit="index" />
    <MacroChartCard id="macro-leading-consumer" :title="t('macroBoard.leading.consumerTitle')" :note="t('macroBoard.leading.consumerNote')" :lines="lines('consumer_confidence')" :missing="missing('consumer_confidence')" :reference="trend" unit="index" />
  </MacroPage>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import MacroChartCard from '../components/macro/MacroChartCard.vue'
import MacroPage from '../components/macro/MacroPage.vue'
import { tList } from '../i18n/index.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { formatDecimal2 } from '../lib/format.js'
import { cyclePhase, formatPoints, latestPoint, periodLabel, recessionSignals, since, span, spanStart, useMacroSeries } from '../lib/macroBoard.js'

const { t } = useI18n()

const state = useMacroSeries(['cli', 'business_confidence', 'consumer_confidence', 'unemployment', 'rate_10y', 'rate_3m'])

// La Thaïlande : pas d'indicateur avancé à l'OCDE
const LEADING_ZONES = ['EA', 'FR', 'US', 'CN']
const COLUMNS = ['cli', 'cliChange', 'phase', 'business', 'consumer']
const DOT = { calm: 'bg-success', watch: 'bg-warning', alert: 'bg-danger' }
const TEXT = { calm: 'text-success', watch: 'text-warning', alert: 'text-danger' }

const trend = computed(() => ({ value: 100, label: t('macroBoard.leading.trend') }))
const zoneName = (zone) => t(`macroBoard.zones.${zone}`)
const pointsOf = (key, zone) => state.series[key]?.points?.[zone] ?? []

function lines(key) {
  const start = spanStart(span.value)
  return LEADING_ZONES.map((zone) => ({ zone, name: zoneName(zone), points: since(pointsOf(key, zone), start) })).filter((line) => line.points.length)
}
const missing = (key) => LEADING_ZONES.filter((zone) => !pointsOf(key, zone).length).map(zoneName)

const barometer = computed(() =>
  LEADING_ZONES.map((zone) => ({
    zone,
    name: zoneName(zone),
    ...recessionSignals({
      cli: pointsOf('cli', zone),
      unemployment: pointsOf('unemployment', zone),
      rate10: pointsOf('rate_10y', zone),
      rate3: pointsOf('rate_3m', zone),
      consumer: pointsOf('consumer_confidence', zone),
    }),
  })),
)

const latestRows = computed(() =>
  LEADING_ZONES.map((zone) => ({
    zone,
    name: zoneName(zone),
    phase: cyclePhase(pointsOf('cli', zone)),
    business: latestPoint(pointsOf('business_confidence', zone)),
    consumer: latestPoint(pointsOf('consumer_confidence', zone)),
  })),
)
</script>
