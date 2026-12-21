<!--
  Page « Portfolio Snapshot » (/charts/snapshot) : où en est ton patrimoine aujourd'hui.
  Haut : « Ton patrimoine » : en tête, patrimoine financier et patrimoine d'usage (UsageSummary.vue), anneau des types
  d'actifs (ou, au choix, des sous-types : colonne Sub Asset, en nuances de la couleur de leur type), puis un anneau pour le financier et un pour l'usage, par type ou par sous-type comme celui du bloc (UsageSplit.vue) ; en sous-type, la dette d'un bien (son prêt) le suit par le compte commun (lib/snapshot.js) ; le choix des sous-types d'usage est sous le menu de Charts (UsageMenuSettings.vue) ;
  puis « Variation du patrimoine » : l'année, le mois, 24 h et
  depuis une date choisie (en % et en montant), avec sous l'anneau le total des plus-values latentes si la feuille donne
  la colonne Invested (le détail dans Envelopes) ; puis d'où vient la variation du mois (versements, retraits et impôts,
  gain de tes placements : components/MonthBridge.vue, lib/monthBridge.js) ; puis l'écart à ta cible de Models > Target
  (components/TargetGap.vue) ; puis la variation par sous-type sur les périodes choisies
  (lib/charts/subAssetPerformance.js). Le triangle rendement, sécurité, liquidité est dans Models > Target (TriangleCard.vue).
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
      <!-- Alertes du mois : écart à la cible, liquidités, concentration, synchronisation, cellules illisibles -->
      <MonthAlerts v-if="isChartVisible('snapshot-alerts')" class="mt-10" :tables="alertTables" />

      <!-- Vue d'ensemble -->
      <section aria-labelledby="titre-actifs" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
        <div class="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
          <div>
            <h2 id="titre-actifs" class="text-h3 text-ink">{{ t('snapshotPage.yourWealth') }}</h2>
            <!-- Montants de l'anneau et de son tableau : bouton Brut / Net du menu de Charts -->
            <p class="mt-1 text-sm text-ink-2">{{ amountsLine }}</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <!-- Découpage de l'anneau : par type (colonne Asset) ou par sous-type (Sub Asset), si la feuille a la colonne -->
            <SegmentedControl
              v-if="wealthView === 'chart' && model.subRing"
              :model-value="ringBy"
              :options="RING_BY"
              :label="t('snapshotPage.ringBy.label')"
              data-testid="snapshot-ring-by"
              @update:model-value="setRingBy"
            />
            <SegmentedControl v-model="wealthView" :options="VIEWS" :label="t('chartUi.display')" data-testid="snapshot-view" />
          </div>
        </div>

        <!-- Patrimoine financier et patrimoine d'usage, en tête : montants, parts, barre ; détail plus bas, choix sous le menu -->
        <UsageSummary :portfolio="portfolio.data.value" :mode="model.mode" />

        <!-- Vue Tableau : toutes les positions, type par type (les chiffres de l'infobulle de l'anneau) -->
        <div v-if="wealthView === 'table'" class="p-4 sm:p-6">
          <DataTableView
            :columns="wealthTable.columns"
            :rows="wealthTable.rows"
            :numeric="wealthTable.numeric"
            :caption="t('chartUi.tableVersion', { title: t('snapshotPage.yourWealth') })"
          />
        </div>

        <!-- Anneau (la place qui reste) et montants par type (colonne étroite : libellé près de son montant) ; le même
             composant montre ta répartition dans Models > Classic et Target. Anneau masquable pour tous par le
             propriétaire (rubrique Visibility) : la liste reste -->
        <AssetRing
          v-else
          class="p-4 sm:p-6"
          :parts="ring.parts"
          :total="ring.total"
          :caption="model.mode === 'net' ? t('chart.netWorth') : t('chart.totalAssets')"
          :details="ring.details"
          :chart="showDonut"
          :list-label="ring === model ? '' : t('snapshotPage.ringBy.listLabel')"
        />

        <!-- Un anneau pour le financier et un pour l'usage (vue Graphique), par type ou par sous-type comme l'anneau du bloc -->
        <UsageSplit :portfolio="portfolio.data.value" :mode="model.mode" :rings="wealthView === 'chart'" :by="model.subRing ? ringBy : 'asset'" />

        <!-- Tes crédits : leur total ici, le détail par prêt dans Flow (lib/charts/flowDebts.js) -->
        <p v-if="wealthView === 'chart' && model.liabilities < 0" class="border-t border-line px-4 py-3 text-sm text-ink-2 sm:px-6" data-testid="snapshot-credits">
          {{ t('snapshotPage.creditsLine', { amount: formatAmount(-model.liabilities) }) }}
          <router-link to="/charts/flow#carte-debts-by-asset" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.flow }}</router-link>
        </p>

        <!-- Plus-values latentes (colonne Invested de portfolio) : le total ici, le détail dans Envelopes -->
        <p v-if="wealthView === 'chart' && unrealized" class="border-t border-line px-4 py-3 text-sm text-ink-2 sm:px-6" data-testid="snapshot-unrealized">
          {{ t('unrealized.snapshotLine', { gain: formatAmountChange(unrealized.total.gain), pct: formatChange(unrealized.total.pct), invested: formatAmount(unrealized.total.invested) }) }}
          <router-link to="/charts/envelopes#plus-values" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.envelopes }}</router-link>
        </p>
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


      <div class="mt-12 max-w-3xl space-y-1 border-t border-line pt-6 text-sm text-ink-2">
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
import { computed, ref } from 'vue'
import PageState from '../components/PageState.vue'
import DataTableView from '../components/charts/DataTableView.vue'
import SegmentedControl from '../components/ui/SegmentedControl.vue'
import { usePageModel } from '../composables/usePageModel.js'
import ConversionNote from '../components/ConversionNote.vue'
import ChartGroup from '../components/charts/ChartGroup.vue'
import MonthBridge from '../components/MonthBridge.vue'
import MonthAlerts from '../components/MonthAlerts.vue'
import TargetGap from '../components/TargetGap.vue'
import UsageSplit from '../components/UsageSplit.vue'
import UsageSummary from '../components/UsageSummary.vue'
import AssetRing from '../components/AssetRing.vue'
import { monthBridge } from '../lib/monthBridge.js'
import { SNAPSHOT_CHARTS } from '../lib/charts/index.js'
import { collectDropped } from '../lib/aggregate.js'
import { amountMode, amountNote, droppedNote } from '../lib/amounts.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { formatAmount, formatAmountChange, formatChange, formatDateLong } from '../lib/format.js'
import { unrealizedGains } from '../lib/unrealized.js'
import { buildSnapshot, detailTable, signedAmount, signedPercent2, sinceYesterday } from '../lib/snapshot.js'
import { snapshotSince, snapshotSinceSetting } from '../lib/snapshotSince.js'
import { readPreference, writePreference } from '../lib/preferences.js'

const { t } = useI18n()

const showDonut = computed(() => isChartVisible('snapshot-donut'))

// « Ton patrimoine » : anneau et montants par type, ou toutes les positions en tableau (le détail de chaque type)
const VIEWS = [
  { value: 'chart', label: t('chartUi.chart') },
  { value: 'table', label: t('chartUi.table') },
]
const wealthView = ref('chart')

// Anneau par type (Asset) ou par sous-type (Sub Asset, lib/snapshot.js : subAssetRing) ; choix gardé par le navigateur
// (préférence « snapshotRing »). Le tableau reste par type : il donne déjà le sous-type de chaque position.
const RING_BY = computed(() => [
  { value: 'asset', label: t('snapshotPage.ringBy.asset') },
  { value: 'sub', label: t('snapshotPage.ringBy.sub') },
])
const ringBy = ref(readPreference('snapshotRing') === 'sub' ? 'sub' : 'asset')
function setRingBy(value) {
  ringBy.value = value
  writePreference('snapshotRing', value)
}
const ring = computed(() => (ringBy.value === 'sub' && model.value?.subRing ? model.value.subRing : model.value))
const wealthTable = computed(() => (status.value === 'ready' ? detailTable(model.value) : { columns: [], rows: [], numeric: [] }))

// Dettes : la couleur des baisses du site

// history est facultative (point de départ des variations de l'année et du mois) : la page ne l'attend pas ;
// inout aussi (versements et retraits du pont du mois), et budget (liquidités des alertes du mois).
const { status, model, error, missingTable, tables, reload } = usePageModel({
  required: ['portfolio'],
  optional: ['history', 'inout', 'budget'],
  build: ({ portfolio, history }) => {
    const [result, dropped] = collectDropped(() =>
      buildSnapshot(portfolio, history, undefined, amountMode.value, snapshotSince.value),
    )
    return { ...result, dropped }
  },
})
const { portfolio, history, inout, budget } = tables

// Plus-values latentes : sur les montants de portfolio tels quels (actifs, sans les dettes)
const unrealized = computed(() => (status.value === 'ready' ? unrealizedGains(portfolio.data.value) : null))

// Tables lues par la page, pour les alertes du mois (cellules illisibles, liquidités, synchronisation)
const alertTables = computed(() => ({
  portfolio: portfolio.data.value,
  history: history.data.value,
  inout: inout.data.value,
  budget: budget.data.value,
}))

const subtitle = computed(() =>
  model.value?.asOf
    ? t('strategy.positionsAt', { date: formatDateLong(model.value.asOf) })
    : t('snapshotPage.defaultSubtitle'),
)

// « Montants bruts : … » ou « Montants nets : … », et les types écartés parce que négatifs en net
const amountsLine = computed(() =>
  status.value === 'ready' ? [amountNote(model.value.mode), droppedNote(model.value.dropped)].filter(Boolean).join(' ') : '',
)
// Phrase sous « Variation du patrimoine » : brut ou net, selon le bouton du menu de Charts
const changesLead = computed(() =>
  amountMode.value === 'net' ? t('snapshotPage.wealthChangesLead.net') : t('snapshotPage.wealthChangesLead.gross'),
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
