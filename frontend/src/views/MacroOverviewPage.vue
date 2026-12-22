<!--
  Page « Overview » de la rubrique Macro (/macro/overview, /macro y mène ; menu à gauche : MacroLayout.vue) : la
  conjoncture en un coup d'œil.
  - l'horloge du cycle : chaque zone placée selon son indicateur avancé (écart à 100, variation sur un mois), avec ses
    six derniers mois (cycleTrail, lib/charts/macroBoard.js : cycleClockOption) ;
  - une carte par zone : phase du cycle, voyant du baromètre de récession, taux directeur, inflation, chômage,
    croissance (avec un lien vers la page de chaque chiffre) ;
  - ce qui a changé récemment : taux directeurs qui ont bougé dans les 3 derniers mois (lastMove), phases qui viennent
    de changer (phaseChange), règle de Sahm au-dessus du seuil ;
  - pour aller plus loin : Projection > Regimes et Macro factors.
  Données : GET /api/macro/ (les séries des autres pages, gardées pour la visite ; lib/macroBoard.js).
-->
<template>
  <MacroPage :menu="MENU_NAMES.mac_overview" :title="t('macroBoard.overview.title')" :lead="t('macroBoard.overview.lead')" :state="state" :sources="['oecd', 'bis', 'eurostat', 'worldbank']" :limits="tList('macroBoard.overview.limits')" :spans="false">
    <section v-if="isChartVisible('macro-overview-clock')" class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-horloge">
      <header class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-horloge" class="text-h3 text-ink">{{ t('macroBoard.overview.clockTitle') }}</h2>
        <p class="mt-1 max-w-3xl text-ink-2">{{ t('macroBoard.overview.clockNote') }}</p>
      </header>
      <div class="p-4 sm:p-6">
        <p v-if="!trails.length" class="rounded-lg bg-wash px-4 py-6 text-center text-ink-2">{{ t('macroBoard.noValues') }}</p>
        <BaseChart v-else :option="clockOption" :height="420" :min-width="480" :label="t('macroBoard.overview.clockTitle')" />
      </div>
    </section>

    <section class="mt-8" aria-labelledby="titre-zones">
      <h2 id="titre-zones" class="text-h3 text-ink">{{ t('macroBoard.overview.zonesTitle') }}</h2>
      <ul class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <li v-for="card in cards" :key="card.zone" class="rounded-xl border border-line bg-paper p-5 shadow-soft" :data-testid="`macro-zone-${card.zone}`">
          <div class="flex items-start justify-between gap-3">
            <h3 class="font-semibold text-ink">{{ card.name }}</h3>
            <router-link v-if="card.barometer.known" to="/macro/leading" class="flex shrink-0 items-center gap-1.5 text-xs font-medium hover:underline" :class="TEXT[card.barometer.level]">
              <span class="h-2 w-2 rounded-full" :class="DOT[card.barometer.level]" aria-hidden="true"></span>{{ t(`macroBoard.leading.levels.${card.barometer.level}`) }}
            </router-link>
          </div>
          <p v-if="card.phase" class="mt-1 text-sm text-ink-2">{{ t('macroBoard.overview.phase', { phase: t(`macroBoard.phases.${card.phase.phase}`) }) }}</p>
          <dl class="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <div v-for="figure in card.figures" :key="figure.key">
              <dt class="text-ink-3">
                <router-link :to="figure.to" class="hover:text-ink hover:underline">{{ t(`macroBoard.overview.figures.${figure.key}`) }}</router-link>
              </dt>
              <dd class="mt-0.5 font-semibold tabular-nums" :class="figure.danger ? 'text-danger' : 'text-ink'" :title="figure.period">{{ figure.text }}</dd>
            </div>
          </dl>
        </li>
      </ul>
    </section>

    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-changements">
      <h2 id="titre-changements" class="text-h3 text-ink">{{ t('macroBoard.overview.changesTitle') }}</h2>
      <ul v-if="changes.length" class="mt-3 list-disc space-y-2 pl-5 text-ink-2">
        <li v-for="line in changes" :key="line">{{ line }}</li>
      </ul>
      <p v-else class="mt-3 text-ink-2">{{ t('macroBoard.overview.noChanges') }}</p>
    </section>

    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-plus-loin">
      <h2 id="titre-plus-loin" class="text-h3 text-ink">{{ t('macroBoard.overview.furtherTitle') }}</h2>
      <ul class="mt-3 space-y-2 text-ink-2">
        <li>
          <router-link to="/plan/projection/regimes" class="font-semibold text-accent underline-offset-4 hover:underline">{{ MENU_NAMES.projection }} · {{ MENU_NAMES.regimes }}</router-link>
          — {{ t('macroBoard.overview.regimes') }}
        </li>
        <li>
          <router-link to="/plan/projection/macro-factors" class="font-semibold text-accent underline-offset-4 hover:underline">{{ MENU_NAMES.projection }} · {{ MENU_NAMES.macro }}</router-link>
          — {{ t('macroBoard.overview.factors') }}
        </li>
      </ul>
    </section>
  </MacroPage>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../components/charts/BaseChart.vue'
import MacroPage from '../components/macro/MacroPage.vue'
import { tList } from '../i18n/index.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { cycleClockOption } from '../lib/charts/macroBoard.js'
import { formatDecimal2 } from '../lib/format.js'
import { isChartVisible } from '../lib/hiddenCharts.js'
import {
  cyclePhase,
  cycleTrail,
  formatPoints,
  formatRate,
  lastMove,
  latestPoint,
  periodLabel,
  phaseChange,
  recessionSignals,
  SAHM_THRESHOLD,
  sahmPoints,
  shiftPeriod,
  useMacroSeries,
  ZONES,
} from '../lib/macroBoard.js'

const { t } = useI18n()

const state = useMacroSeries([
  'cli',
  'consumer_confidence',
  'policy_rate',
  'rate_10y',
  'rate_3m',
  'inflation',
  'inflation_annual',
  'unemployment',
  'unemployment_annual',
  'growth',
  'growth_annual',
])

const CLOCK_ZONES = ['EA', 'FR', 'US', 'CN']
const DOT = { calm: 'bg-success', watch: 'bg-warning', alert: 'bg-danger' }
const TEXT = { calm: 'text-success', watch: 'text-warning', alert: 'text-danger' }
const RECENT_MONTHS = 3 // un taux directeur qui a bougé depuis : dans « Ce qui a changé »

const zoneName = (zone) => t(`macroBoard.zones.${zone}`)
const pointsOf = (key, zone) => state.series[key]?.points?.[zone] ?? []
/** Série mensuelle ou trimestrielle de la zone, sinon annuelle : { point, freq }. */
function latestOf(key, zone, freq = 'M') {
  const frequent = latestPoint(pointsOf(key, zone))
  return frequent ? { point: frequent, freq } : { point: latestPoint(pointsOf(`${key}_annual`, zone)), freq: 'A' }
}

const trails = computed(() =>
  CLOCK_ZONES.map((zone) => ({ zone, name: zoneName(zone), points: cycleTrail(pointsOf('cli', zone)) })).filter((trail) => trail.points.length),
)
const clockOption = computed(() =>
  cycleClockOption(trails.value, {
    ...Object.fromEntries(['expansion', 'slowdown', 'contraction', 'recovery'].map((phase) => [phase, t(`macroBoard.phases.${phase}`)])),
    level: t('macroBoard.leading.columns.cli'),
    change: t('macroBoard.leading.columns.cliChange'),
    levelAxis: t('macroBoard.overview.levelAxis'),
  }),
)

const cards = computed(() =>
  ZONES.map((zone) => {
    const policy = latestPoint(pointsOf('policy_rate', zone === 'FR' ? 'EA' : zone))
    const inflation = latestOf('inflation', zone)
    const unemployment = latestOf('unemployment', zone)
    const growth = latestOf('growth', zone, 'Q')
    const figure = (key, to, entry, danger = false) => ({
      key,
      to,
      text: entry?.point ? formatRate(entry.point[1]) : '–',
      period: entry?.point ? periodLabel(entry.point[0], entry.freq) : '',
      danger: Boolean(entry?.point) && danger,
    })
    return {
      zone,
      name: zoneName(zone),
      phase: cyclePhase(pointsOf('cli', zone)),
      barometer: recessionSignals({
        cli: pointsOf('cli', zone),
        unemployment: pointsOf('unemployment', zone),
        rate10: pointsOf('rate_10y', zone),
        rate3: pointsOf('rate_3m', zone),
        consumer: pointsOf('consumer_confidence', zone),
      }),
      figures: [
        figure('policy', '/macro/rates', policy ? { point: policy, freq: 'M' } : null),
        figure('inflation', '/macro/inflation', inflation),
        figure('unemployment', '/macro/labor', unemployment),
        figure('growth', '/macro/labor', growth, (growth.point?.[1] ?? 0) < 0),
      ],
    }
  }),
)

// Ce qui a changé récemment : taux directeurs, phases du cycle, règle de Sahm
const changes = computed(() => {
  const out = []
  for (const zone of ZONES) {
    const points = pointsOf('policy_rate', zone)
    const move = lastMove(points)
    const last = latestPoint(points)
    if (move && last && move.period > shiftPeriod(last[0], -RECENT_MONTHS)) {
      out.push(
        t(`macroBoard.overview.changes.${move.to > move.from ? 'rateUp' : 'rateDown'}`, {
          zone: zoneName(zone),
          points: t('macroBoard.points', { value: formatDecimal2(Math.abs(move.to - move.from)) }),
          month: periodLabel(move.period),
          rate: formatRate(move.to),
        }),
      )
    }
  }
  for (const zone of CLOCK_ZONES) {
    const change = phaseChange(pointsOf('cli', zone))
    if (change) out.push(t('macroBoard.overview.changes.phase', { zone: zoneName(zone), phase: t(`macroBoard.phases.${change.now}`), month: periodLabel(change.period) }))
    const sahm = latestPoint(sahmPoints(pointsOf('unemployment', zone)))
    if (sahm && sahm[1] >= SAHM_THRESHOLD) out.push(t('macroBoard.overview.changes.sahm', { zone: zoneName(zone), value: formatPoints(sahm[1]), month: periodLabel(sahm[0]) }))
  }
  return out
})
</script>
