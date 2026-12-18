<!--
  Page « Portfolio Snapshot » (/charts/snapshot) : où en est ton patrimoine aujourd'hui.
  Haut : « Ton patrimoine », anneau des types d'actifs ; puis « Variation du patrimoine » : l'année, le mois, 24 h et
  depuis une date choisie (en % et en montant) ; puis d'où vient la variation du mois (versements, retraits et impôts,
  gain de tes placements : components/MonthBridge.vue, lib/monthBridge.js) ; puis l'écart à ta cible de Models > Target
  (components/TargetGap.vue) ; puis la variation par sous-type sur les périodes choisies
  (lib/charts/subAssetPerformance.js) ; puis le triangle rendement, sécurité, liquidité (lib/charts/triangle.js).
  Bas : pour chaque type d'actif, ses sous-types, instruments, enveloppes, courtiers et zones.
  Calculs dans lib/snapshot.js. Les deux variations vont du dernier relevé de history avant le 1er janvier / le 1er du mois
  (de la date des positions) jusqu'à portfolio ; si history manque, la page s'affiche quand même. La variation sur 24 h
  part du total de portfolio gardé par le serveur la veille (previous_day, backend wealth/daily.py).
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.snapshot') }}</h1>
      <p class="mt-3 text-lead text-ink-2" aria-live="polite">{{ subtitle }}</p>
      <ConversionNote :table="portfolio.data.value" class="mt-2" testid="snapshot-converted" />
    </header>

    <PageState
      :status="status"
      :error="error"
      :missing-table="missingTable"
      :problem="model?.problem"
      :empty="model?.empty"
      :reload="reload"
      table="portfolio"
      kind="page"
      :loading-text="t('snapshotPage.loading')"
    >
      <!-- Vue d'ensemble -->
      <section aria-labelledby="titre-actifs" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
        <div class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-actifs" class="text-h3 text-ink">{{ t('snapshotPage.yourWealth') }}</h2>
          <!-- Montants de l'anneau et du détail : bouton Brut / Net du menu de Charts -->
          <p class="mt-1 text-sm text-ink-2">{{ amountsLine }}</p>
        </div>

        <!-- Anneau (la place qui reste) et montants par type (colonne étroite : libellé près de son montant) -->
        <div class="grid items-center gap-8 p-4 sm:p-6" :class="{ 'md:grid-cols-[minmax(0,1fr)_minmax(0,320px)]': showDonut }">
          <!-- Anneau masquable pour tous par le propriétaire (rubrique Visibility) : la liste reste -->
          <BaseChart v-if="showDonut" :option="donut" :height="420" :label="donutSummary" />
          <ul class="divide-y divide-line" :aria-label="t('snapshotPage.amountsByType')">
            <li v-for="item in model.legend" :key="item.name" class="flex items-center gap-3 py-2.5">
              <span class="h-3 w-3 shrink-0 rounded-[3px]" :style="{ backgroundColor: item.color }" aria-hidden="true"></span>
              <span class="min-w-0 flex-1 text-ink">{{ item.name }}</span>
              <span class="shrink-0 text-right">
                <span class="block whitespace-nowrap font-semibold tabular-nums text-ink">{{ item.amount }}</span>
                <span class="block whitespace-nowrap text-sm tabular-nums text-ink-2">{{ item.share }}</span>
              </span>
            </li>
          </ul>
        </div>

      </section>

      <!-- Variation du patrimoine : l'année, le mois, 24 h et depuis une date choisie ; en % et en montant -->
      <section aria-labelledby="titre-variations" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
        <div class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-variations" class="text-h3 text-ink">{{ t('snapshotPage.wealthChanges') }}</h2>
          <!-- Brut ou net, selon le bouton du menu de Charts -->
          <p class="mt-1 text-sm text-ink-2">{{ changesLead }}</p>
        </div>
        <dl class="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:p-6 xl:grid-cols-4" data-testid="snapshot-changes">
          <div v-for="kpi in kpis" :key="kpi.key" class="rounded-lg border border-line bg-wash p-4">
            <dt class="text-sm text-ink-2">
              <label v-if="kpi.key === 'custom'" for="snapshot-since">{{ kpi.label }}</label>
              <template v-else>{{ kpi.label }}</template>
            </dt>
            <dd v-if="kpi.key === 'custom'" class="mt-1">
              <input
                id="snapshot-since"
                :value="snapshotSince"
                type="date"
                :max="model.asOf"
                class="w-full rounded-lg border border-line-strong bg-paper px-2 py-1 text-sm text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                @change="snapshotSinceSetting.set($event.target.value)"
              />
            </dd>
            <dd class="mt-1 text-2xl font-bold tabular-nums text-ink">{{ kpi.value }}</dd>
            <dd v-if="kpi.amount" class="text-sm font-semibold tabular-nums text-ink-2">{{ kpi.amount }}</dd>
            <dd class="mt-1 text-sm text-ink-3">{{ kpi.hint }}</dd>
            <!-- 24 h : d'où vient la variation (prix des placements cotés, le reste) -->
            <dd v-if="kpi.details?.length" class="mt-2 space-y-1 border-t border-line pt-2 text-xs text-ink-2">
              <p v-for="line in kpi.details" :key="line.label" class="flex items-baseline justify-between gap-2">
                <span>{{ line.label }}</span>
                <span class="shrink-0 whitespace-nowrap font-semibold tabular-nums text-ink">{{ line.amount }}</span>
              </p>
            </dd>
          </div>
        </dl>
        <p v-if="snapshotSinceSetting.error.value" class="px-4 pb-4 text-sm text-danger sm:px-6" role="alert">
          {{ snapshotSinceSetting.error.value }}
        </p>
      </section>

      <!-- D'où vient la variation du mois : toujours en net, comme Performance (history, inout et portfolio) -->
      <section
        v-if="bridge && isChartVisible('snapshot-bridge')"
        aria-labelledby="titre-pont"
        class="mt-10 rounded-xl border border-line bg-paper shadow-soft"
      >
        <div class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-pont" class="text-h3 text-ink">{{ t('snapshotPage.bridge.title') }}</h2>
          <p class="mt-1 text-sm text-ink-2">{{ bridgeLead }}</p>
        </div>
        <div class="p-4 sm:p-6">
          <MonthBridge :bridge="bridge" />
          <p v-if="bridgeNote" class="mt-3 text-sm text-ink-2">{{ bridgeNote }}</p>
        </div>
      </section>

      <!-- Écart à ta cible (Models > Target) et montant à déplacer pour la rejoindre aujourd'hui -->
      <TargetGap v-if="isChartVisible('snapshot-target')" class="mt-10" :portfolio="portfolio.data.value" />

      <!-- Variation par sous-type (stock, bitcoin, gold, ETF…), périodes en jours au choix -->
      <ChartGroup class="mt-10" :charts="SNAPSHOT_CHARTS" />

      <!-- Triangle rendement, sécurité, liquidité : familles détenues et barycentre pondéré par les montants (aucun montant affiché) -->
      <section
        v-if="triangle && isChartVisible('snapshot-triangle')"
        aria-labelledby="titre-triangle"
        class="mt-10 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6"
        data-testid="snapshot-triangle"
      >
        <h2 id="titre-triangle" class="text-h3 text-ink">{{ t('snapshotPage.triangle.title') }}</h2>
        <p class="mt-1 max-w-3xl text-sm text-ink-2">{{ t('snapshotPage.triangle.lead') }}</p>
        <BaseChart class="mt-4" :option="triangleChart" :height="480" :min-width="740" :label="triangleSummary" />
        <p class="mt-2 font-semibold text-ink">
          {{ t('snapshotPage.triangle.barycenterLine', { parts: barycenterText(triangle.barycenter) }) }}
        </p>
        <div class="mt-2 space-y-1 text-sm text-ink-2">
          <p v-if="triangle.excluded.length">{{ t('snapshotPage.triangle.excluded', { types: triangle.excluded.join(', ') }) }}</p>
          <p v-if="triangle.unknown.length">{{ t('snapshotPage.triangle.unknown', { types: triangle.unknown.join(', ') }) }}</p>
          <p v-if="triangle.dropped.length">{{ t('snapshotPage.triangle.dropped', { families: triangle.dropped.join(', ') }) }}</p>
          <p>{{ triangleNote }}</p>
        </div>
      </section>

      <!-- Tes dettes (mode Brut) : par instrument, en positif -->
      <section
        v-if="model.debts.length"
        aria-labelledby="titre-dettes"
        class="mt-10 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6"
      >
        <h2 id="titre-dettes" class="text-h3 text-ink">{{ t('snapshotPage.yourDebts') }}</h2>
        <p class="mt-1 tabular-nums text-ink-2">
          {{ t('snapshotPage.debtsTotal', { amount: formatAmount(Math.abs(model.liabilities)) }) }}
        </p>
        <ShareBars class="mt-4 max-w-2xl" :items="model.debts" :color="DEBT_COLOR" :label="t('snapshotPage.yourDebts')" />
      </section>

      <!-- Détail par type d'actif -->
      <section aria-labelledby="titre-detail" class="mt-14">
        <h2 id="titre-detail" class="text-h3 text-ink">{{ t('snapshotPage.detailTitle') }}</h2>
        <p class="mt-2 max-w-2xl text-ink-2">
          {{ t('snapshotPage.detailLead') }}
        </p>

        <ul class="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          <li v-for="type in model.types" :key="type.name" class="rounded-xl border border-line bg-paper shadow-soft">
            <div class="border-b border-line p-4 sm:p-6">
              <h3 class="flex items-center gap-2 text-h3 text-ink">
                <span class="h-3 w-3 shrink-0 rounded-[3px]" :style="{ backgroundColor: type.color }" aria-hidden="true"></span>
                {{ type.name }}
              </h3>
              <p class="mt-1 tabular-nums text-ink-2">
                <span class="font-semibold text-ink">{{ formatAmount(type.value) }}</span> ·
                {{ t('snapshotPage.ofWealth', { share: percent(type.share) }) }}
              </p>
              <!-- Mode net : le détail ci-dessous reste celui des actifs du type -->
              <p v-if="type.debts > 0" class="mt-1 text-sm tabular-nums text-ink-3">
                {{ t('snapshotPage.typeDebts', { amount: formatAmount(type.debts) }) }}
              </p>
            </div>
            <div class="space-y-6 p-4 sm:p-6">
              <section v-for="dim in type.dimensions" :key="dim.key">
                <h4 class="text-sm font-semibold text-ink">{{ dim.label }}</h4>
                <ShareBars class="mt-2.5" :items="dim.items" :color="type.color" :label="t('snapshotPage.dimOf', { dim: dim.label, type: type.name })" />
              </section>
              <p v-if="!type.dimensions.length" class="text-ink-2">
                {{ t('snapshotPage.noDetail') }}
              </p>
            </div>
          </li>
        </ul>

        <p v-if="model.missing.length" class="mt-6 text-ink-2">
          {{ t('snapshotPage.noData', { types: model.missing.join(', ') }) }}
        </p>
      </section>

      <div class="mt-12 max-w-3xl space-y-1 border-t border-line pt-6 text-sm text-ink-2">
        <p v-if="model.usedColumns.length">{{ t('snapshotPage.columnsRead', { columns: model.usedColumns.join(' ; ') }) }}</p>
        <p v-if="model.missingDimensions.length">
          {{ t('snapshotPage.noColumnFor', { dims: model.missingDimensions.join(', ') }) }}
        </p>
        <i18n-t keypath="snapshotPage.footer" tag="p" scope="global">
          <template #sheet>
            <router-link to="/googlesheet" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">GoogleSheet</router-link>
          </template>
        </i18n-t>
      </div>
    </PageState>
  </div>
</template>

<script setup>
import { isChartVisible } from '../lib/hiddenCharts.js'
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import PageState from '../components/PageState.vue'
import BaseChart from '../components/charts/BaseChart.vue'
import ShareBars from '../components/charts/ShareBars.vue'
import { usePageModel } from '../composables/usePageModel.js'
import ConversionNote from '../components/ConversionNote.vue'
import ChartGroup from '../components/charts/ChartGroup.vue'
import MonthBridge from '../components/MonthBridge.vue'
import TargetGap from '../components/TargetGap.vue'
import { monthBridge } from '../lib/monthBridge.js'
import { SNAPSHOT_CHARTS } from '../lib/charts/index.js'
import { collectDropped } from '../lib/aggregate.js'
import { amountMode, amountNote, droppedNote } from '../lib/amounts.js'
import { NEGATIVE, chartInk } from '../lib/palette.js'
import { donutOption } from '../lib/charts/assetDonut.js'
import { formatAmount, formatDateLong, percent } from '../lib/format.js'
import { buildSnapshot, signedAmount, signedPercent2, sinceYesterday } from '../lib/snapshot.js'
import { snapshotSince, snapshotSinceSetting } from '../lib/snapshotSince.js'
import { barycenterText, buildTriangle, triangleOption } from '../lib/charts/triangle.js'
import { useTheme } from '../composables/useTheme.js'

const { t } = useI18n()

const showDonut = computed(() => isChartVisible('snapshot-donut'))

// Dettes : la couleur des baisses du site
const DEBT_COLOR = NEGATIVE

// history est facultative (point de départ des variations de l'année et du mois) : la page ne l'attend pas ;
// inout aussi (versements et retraits du pont du mois).
const { status, model, error, missingTable, tables, reload } = usePageModel({
  required: ['portfolio'],
  optional: ['history', 'inout'],
  build: ({ portfolio, history }) => {
    const [result, dropped] = collectDropped(() =>
      buildSnapshot(portfolio, history, undefined, amountMode.value, snapshotSince.value),
    )
    return { ...result, dropped }
  },
})
const { portfolio, history, inout } = tables

const subtitle = computed(() =>
  model.value?.asOf
    ? t('strategy.positionsAt', { date: formatDateLong(model.value.asOf) })
    : t('snapshotPage.defaultSubtitle'),
)

const donut = computed(() => (status.value === 'ready' ? donutOption(model.value.parts, model.value.total, model.value.mode === 'net' ? t('chart.netWorth') : t('chart.totalAssets'), undefined, model.value.details) : {}))

// Triangle rendement, sécurité, liquidité : montants bruts ou nets selon le bouton Brut / Net, comme l'anneau
const theme = useTheme()
const triangle = computed(() => {
  if (status.value !== 'ready' || !portfolio.data.value) return null
  const result = buildTriangle(portfolio.data.value, amountMode.value)
  return result.empty ? null : result
})
// Couleurs du triangle et du barycentre : suivent le mode clair / sombre
const triangleChart = computed(() => (triangle.value ? triangleOption(triangle.value, chartInk(theme.isDark.value ? 'dark' : 'light')) : {}))
const triangleNote = computed(() =>
  amountMode.value === 'net' ? t('snapshotPage.triangle.noteNet') : t('snapshotPage.triangle.noteGross'),
)
const triangleSummary = computed(() =>
  triangle.value
    ? t('snapshotPage.triangle.a11y', {
        count: triangle.value.points.filter((point) => point.held).length,
        parts: barycenterText(triangle.value.barycenter),
      })
    : '',
)

// « Montants bruts : … » ou « Montants nets : … », et les types écartés parce que négatifs en net
const amountsLine = computed(() =>
  status.value === 'ready' ? [amountNote(model.value.mode), droppedNote(model.value.dropped)].filter(Boolean).join(' ') : '',
)
// Phrase sous « Variation du patrimoine » : brut ou net, selon le bouton du menu de Charts
const changesLead = computed(() =>
  amountMode.value === 'net' ? t('snapshotPage.wealthChangesLead.net') : t('snapshotPage.wealthChangesLead.gross'),
)
const donutSummary = computed(() =>
  status.value === 'ready'
    ? t('snapshotPage.donutA11y', {
        count: model.value.legend.length,
        total: formatAmount(model.value.total),
        biggest: model.value.legend[0].name,
        share: model.value.legend[0].share,
      })
    : '',
)

// D'où vient la variation du mois : en net quel que soit le bouton Brut / Net (lib/monthBridge.js)
const bridge = computed(() =>
  status.value === 'ready' && history.data.value
    ? monthBridge(history.data.value, inout.data.value, model.value.asOf, model.value.net)
    : null,
)
const bridgeLead = computed(() =>
  [t('snapshotPage.bridge.lead'), amountMode.value === 'net' ? '' : t('snapshotPage.bridge.leadGross')].filter(Boolean).join(' '),
)
// Sans inout : pas de versements à mettre à part (ou pas encore lus)
const bridgeNote = computed(() => {
  if (!bridge.value || bridge.value.flowsKnown) return ''
  return inout.loading.value ? t('snapshotPage.loadingShort') : t('snapshotPage.bridge.noInout')
})

// Variation sur un jour : « Depuis hier », ou « Depuis ta dernière mise à jour » après une synchronisation sautée
// (sinceYesterday de lib/snapshot.js) ; la date exacte est dessous
const dayLabel = (m) =>
  !m.changes.day || sinceYesterday(m.changes.day, m.asOf) ? t('snapshotPage.sinceYesterday') : t('snapshotPage.sinceLastSync')

// Quatre repères jusqu'aux positions de portfolio : depuis le début de l'année, du mois, sur 24 h et depuis la date
// choisie (lib/snapshotSince.js) ; chacun en pourcentage et en montant
const kpis = computed(() => {
  if (status.value !== 'ready') return []
  const m = model.value
  const since = (change) => t('snapshotPage.since', { date: formatDateLong(change.since) })
  // Pourcentage et écart en montant (devise d'affichage), ou « – »
  const figures = (change) => ({
    value: change ? signedPercent2(change.fraction) : '–',
    amount: change ? signedAmount(change.amount) : '',
  })
  const missing = history.data.value
    ? t('snapshotPage.notEnough')
    : history.loading.value
      ? t('snapshotPage.loadingShort')
      : t('snapshotPage.noHistory')
  // Date choisie : pas encore choisie, pas avant les positions, ou sans relevé utilisable
  const customHint = () => {
    if (m.changes.custom) return since(m.changes.custom)
    if (!snapshotSince.value) return t('snapshotPage.pickDate')
    if (snapshotSince.value >= m.asOf) return t('snapshotPage.dateTooLate', { date: formatDateLong(m.asOf) })
    return missing
  }
  return [
    {
      key: 'year',
      label: t('snapshotPage.thisYear'),
      ...figures(m.changes.year),
      hint: m.changes.year ? since(m.changes.year) : missing,
    },
    {
      key: 'month',
      label: t('snapshotPage.thisMonth'),
      ...figures(m.changes.month),
      hint: m.changes.month ? since(m.changes.month) : missing,
    },
    {
      key: 'day',
      label: dayLabel(m),
      ...figures(m.changes.day),
      hint: m.changes.day ? since(m.changes.day) : t('snapshotPage.noPreviousDay'),
      details: m.changes.dayDetail
        ? [
            { label: t('snapshotPage.dayPrices'), amount: signedAmount(m.changes.dayDetail.prices) },
            { label: t('snapshotPage.dayRest'), amount: signedAmount(m.changes.dayDetail.rest) },
          ]
        : [],
    },
    {
      key: 'custom',
      label: t('snapshotPage.sinceDate'),
      ...figures(m.changes.custom),
      hint: customHint(),
    },
  ]
})
</script>
