<!--
  Page « Markets » de la rubrique Macro (/macro/markets, menu à gauche : MacroLayout.vue) : où en sont les marchés.
  - un tableau : chaque indice boursier (S&P 500, Euro Stoxx 50, CAC 40, Shanghai, SET), l'or, le pétrole (Brent) et
    le dollar : dernière clôture, variation sur un an, écart à la moyenne des 200 dernières séances, écart au plus haut,
    place entre le plus bas et le plus haut d'un an (marketStats) ;
  - la peur sur les marchés : le VIX, son humeur (vixMood) et sa place dans l'historique depuis 2000 (shareBelow) ;
  - deux graphiques ramenés à 100 au début de la période : les indices boursiers (couleur de leur zone), l'or, le
    pétrole et le dollar ;
  - pourquoi pas de ratio de valorisation (CAPE, PER) : pas de source libre ; et un lien vers Simulation > Stress testing.
  Données : GET /api/macro/markets/ (Yahoo Finance, backend/macro/markets.py ; lib/macroBoard.js : useMacroMarkets).
-->
<template>
  <MacroPage :menu="MENU_NAMES.mac_markets" :title="t('macroBoard.markets.title')" :lead="t('macroBoard.markets.lead')" :state="state" :sources="['yahoo']" :limits="tList('macroBoard.markets.limits')">
    <section class="mt-8 rounded-xl border border-line bg-paper shadow-soft" aria-labelledby="titre-marches-derniers">
      <header class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-marches-derniers" class="text-h3 text-ink">{{ t('macroBoard.rates.latestTitle') }}</h2>
        <p class="mt-1 max-w-3xl text-ink-2">{{ t('macroBoard.markets.latestNote') }}</p>
      </header>
      <div class="overflow-x-auto p-4 sm:p-6">
        <table class="w-full min-w-[760px] text-left text-sm">
          <thead class="border-b border-line text-ink-2">
            <tr>
              <th scope="col" class="py-2 pr-4 font-medium">{{ t('macroBoard.markets.columns.market') }}</th>
              <th v-for="column in COLUMNS" :key="column" scope="col" class="py-2 pr-4 text-right font-medium last:pr-0">{{ t(`macroBoard.markets.columns.${column}`) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.key" class="border-b border-line last:border-0">
              <th scope="row" class="py-2 pr-4 font-medium text-ink">
                {{ t(`macroBoard.markets.names.${row.key}`) }}
                <span v-if="row.zone" class="block text-xs font-normal text-ink-3">{{ t(`macroBoard.zones.${row.zone}`) }}</span>
              </th>
              <template v-if="row.stats">
                <td class="py-2 pr-4 text-right tabular-nums text-ink" :title="periodLabel(row.stats.day, 'D')">{{ formatDecimal2(row.stats.value) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums" :class="(row.stats.change1y ?? 0) < 0 ? 'text-danger' : 'text-ink'">{{ formatChange(row.stats.change1y) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums text-ink-2">{{ formatChange(row.stats.trend) }}</td>
                <td class="py-2 pr-4 text-right tabular-nums" :class="(row.stats.drawdown ?? 0) < -0.1 ? 'text-danger' : 'text-ink-2'">{{ formatChange(row.stats.drawdown) }}</td>
                <td class="py-2 text-right">
                  <span v-if="row.stats.position !== null" class="inline-flex items-center gap-2">
                    <span class="relative inline-block h-1.5 w-20 rounded-full bg-wash" aria-hidden="true">
                      <span class="absolute top-1/2 h-3 w-1 -translate-y-1/2 rounded-full bg-accent" :style="{ left: `calc(${Math.round(row.stats.position * 100)}% - 2px)` }"></span>
                    </span>
                    <span class="tabular-nums text-ink-2">{{ percent(row.stats.position) }}</span>
                  </span>
                  <span v-else class="text-ink-3">–</span>
                </td>
              </template>
              <td v-else colspan="5" class="py-2 text-right text-ink-3">{{ t('macroBoard.markets.noPrice') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section v-if="vix" class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-vix" data-testid="macro-vix">
      <h2 id="titre-vix" class="text-h3 text-ink">{{ t('macroBoard.markets.vixTitle') }}</h2>
      <div class="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span class="text-3xl font-bold tabular-nums text-ink">{{ formatDecimal2(vix.value) }}</span>
        <span class="font-semibold" :class="MOOD_TEXT[vix.mood]">{{ t(`macroBoard.markets.moods.${vix.mood}`) }}</span>
      </div>
      <p class="mt-2 max-w-3xl text-ink-2">{{ t('macroBoard.markets.vixNote', { share: percent(vix.share ?? 0), day: periodLabel(vix.day, 'D') }) }}</p>
    </section>

    <MacroChartCard id="macro-markets-equities" :title="t('macroBoard.markets.equitiesTitle')" :note="t('macroBoard.markets.rebasedNote')" :lines="equityLines" freq="D" unit="index" />
    <MacroChartCard id="macro-markets-others" :title="t('macroBoard.markets.othersTitle')" :note="t('macroBoard.markets.rebasedNote')" :lines="otherLines" freq="D" unit="index" />

    <section class="mt-8 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6" aria-labelledby="titre-valorisation">
      <h2 id="titre-valorisation" class="text-h3 text-ink">{{ t('macroBoard.markets.valuationTitle') }}</h2>
      <p class="mt-3 max-w-3xl text-ink-2">{{ t('macroBoard.markets.valuationNote') }}</p>
      <p class="mt-3 max-w-3xl text-ink-2">
        {{ t('macroBoard.markets.stressNote') }}
        <router-link to="/simulation/stress-testing" class="font-semibold text-accent underline-offset-4 hover:underline">{{ MENU_NAMES.simulation }} · {{ MENU_NAMES.stress }}</router-link>
      </p>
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
import { formatChange, formatDecimal2, percent } from '../lib/format.js'
import { marketStats, periodLabel, rebased, shareBelow, span, spanStart, useMacroMarkets, vixMood } from '../lib/macroBoard.js'
import { blues } from '../lib/palette.js'

const { t } = useI18n()

const state = useMacroMarkets()

const COLUMNS = ['last', 'change1y', 'trend', 'drawdown', 'position']
const MOOD_TEXT = { calm: 'text-success', normal: 'text-ink-2', stress: 'text-warning', panic: 'text-danger' }
// L'or, le pétrole et le dollar n'ont pas de zone : leurs nuances de bleu et leurs tracés à eux
const OTHER_COLORS = blues(3)
const OTHER_STYLES = { gold: { color: OTHER_COLORS[0], dash: 'solid' }, brent: { color: OTHER_COLORS[1], dash: 'dashed' }, dollar: { color: OTHER_COLORS[2], dash: 'dotted' } }

const rows = computed(() => state.markets.filter((market) => market.kind !== 'volatility').map((market) => ({ ...market, stats: marketStats(market) })))

const vix = computed(() => {
  const market = state.markets.find((item) => item.kind === 'volatility')
  const stats = market ? marketStats(market) : null
  return stats ? { day: stats.day, value: stats.value, mood: vixMood(stats.value), share: shareBelow(stats.value, market.weekly) } : null
})

/** Courbes ramenées à 100 au début de la période choisie, d'après les clôtures hebdomadaires. */
function linesOf(kinds) {
  const start = spanStart(span.value)
  return state.markets
    .filter((market) => kinds.includes(market.kind))
    .map((market) => ({ zone: market.zone, name: t(`macroBoard.markets.names.${market.key}`), points: rebased(market.weekly, start), ...(OTHER_STYLES[market.key] ?? {}) }))
    .filter((line) => line.points.length)
}
const equityLines = computed(() => linesOf(['equity']))
const otherLines = computed(() => linesOf(['commodity', 'currency']))
</script>
