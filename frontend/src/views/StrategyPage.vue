<!--
  Page « Stratégie actions » (/charts/strategy) : tes actions regroupées de plusieurs façons :
  une carte du monde des pays en premier (colonne Area, components/charts/WorldMapCard.vue), puis les anneaux
  (secteur, moat, localisation, note S&P, business, place de cotation). Plus d'anneau « Instruments » : Envelopes
  montre les instruments de chaque enveloppe.
  Tables lues : portfolio (obligatoire) et stock (facultative : elle fournit les attributs absents de portfolio).
  Calculs dans lib/strategy.js ; le choix d'enveloppe (PEA et CTO, CTO seul…) filtre toutes les cartes à la fois.
  ETF : composition des indices connus (GET /api/funds/, lib/funds.js), ventilée par pays et par secteur ; le bouton
  « Mettre à jour les ETF », à côté du choix d'enveloppe, la relit chez iShares (POST /api/funds/refresh/).
  Sous le choix d'enveloppe : chiffres clés (components/KeyFigures.vue, figures de buildStrategy).
-->
<template>
  <div>
    <PageTabs page="strategy" />
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.strategy') }}</h1>
      <p class="mt-3 text-lead text-ink-2" aria-live="polite">{{ subtitle }}</p>
      <ConversionNote :table="portfolio.data.value" class="mt-2" />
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
      :loading-text="t('strategyPage.loading')"
    >
      <!-- Choix de l'enveloppe (filtre tous les anneaux) et mise à jour de la composition des ETF -->
      <div class="mt-10 flex flex-wrap items-end gap-x-6 gap-y-4">
        <div v-if="model.scopes.length" class="w-full max-w-sm">
          <label for="enveloppe" class="block text-sm font-medium text-ink">{{ t('strategyPage.envelope') }}</label>
          <AppSelect id="enveloppe" v-model="scope" size="lg" display="block" class="mt-1.5">
            <option v-for="option in model.scopes" :key="option.value" :value="option.value">{{ option.label }}</option>
          </AppSelect>
        </div>
        <!-- Relire la composition chez iShares demande un compte -->
        <div v-if="session.authenticated" data-testid="strategy-funds">
          <AppButton
            :variant="model.fundsWaiting ? 'primary' : 'secondary'"
            :disabled="refreshing"
            :aria-busy="refreshing"
            @click="refreshEtf"
          >
            {{ refreshing ? t('strategyPage.funds.refreshing') : t('strategyPage.funds.refresh') }}
          </AppButton>
        </div>
        <p class="w-full max-w-3xl text-sm text-ink-3" aria-live="polite">
          {{ fundsAsOf ? t('strategyPage.funds.asOf', { date: formatDateLong(fundsAsOf) }) : t('strategyPage.funds.none') }}
          {{ t('strategyPage.funds.help') }}
          <span v-if="fundsError" class="block text-danger" role="alert">{{ fundsError }}</span>
        </p>
      </div>

      <!-- Chiffres clés de l'enveloppe choisie : actions, lignes, premier pays, premier secteur -->
      <KeyFigures
        class="mt-8"
        :class="inMenuClass"
        :title="t('strategyPage.figures.title')"
        :lead="t('strategyPage.figures.lead', { scope: model.scopeLabel || t('strategyPage.figures.allScopes') })"
        :items="figures"
        title-id="titre-chiffres-strategie"
        testid="strategy-figures"
      />

      <!-- Carte du monde : pays de la colonne Area, même choix d'enveloppe que les anneaux -->
      <WorldMapCard v-if="showMap" class="mt-8" :map="model.map" />
      <ul class="grid grid-cols-1 gap-6 lg:grid-cols-2" :class="showMap ? 'mt-6' : 'mt-8'">
        <li v-for="chart in rings" :key="chart.key" class="min-w-0">
          <StrategyCard :chart="chart" class="h-full" />
        </li>
      </ul>

      <section v-if="model.skipped.length" class="mt-8 rounded-xl border border-line bg-wash p-5 sm:p-6" aria-labelledby="titre-absents">
        <h2 id="titre-absents" class="text-h3 text-ink">{{ t('strategyPage.skippedTitle') }}</h2>
        <p class="mt-2 text-ink-2">
          {{
            t('strategyPage.skippedText', {
              list: model.skipped.map((item) => t('strategyPage.skippedItem', { title: item.title, tried: item.tried })).join(', '),
            })
          }}
        </p>
      </section>

      <div class="mt-12 max-w-3xl border-t border-line pt-6 text-sm text-ink-2">
        <i18n-t :keypath="model.scopeLabel ? 'strategyPage.footerScope' : 'strategyPage.footer'" tag="p" scope="global">
          <template #scope>{{ model.scopeLabel }}</template>
          <template #sheet>
            <router-link to="/googlesheet" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">GoogleSheet</router-link>
          </template>
        </i18n-t>
        <p v-for="note in model.notes" :key="note" class="mt-2">{{ note }}</p>
        <details class="mt-3">
          <summary class="cursor-pointer font-medium text-ink">{{ t('strategyPage.columnsRead') }}</summary>
          <ul class="mt-2 list-disc space-y-1 pl-5">
            <li v-for="column in model.usedColumns" :key="column">{{ column }}</li>
          </ul>
        </details>
      </div>
    </PageState>
  </div>
</template>

<script setup>
import { inMenuClass, sideRow, useSideFigures } from '../lib/sideFigures.js'
import PageTabs from '../components/PageTabs.vue'
import { isChartVisible } from '../lib/hiddenCharts.js'
import { useI18n } from 'vue-i18n'
import AppSelect from '../components/ui/AppSelect.vue'
import AppButton from '../components/ui/AppButton.vue'
import { computed, onMounted, ref } from 'vue'
import { apiMessage, getFunds, refreshFunds } from '../lib/api.js'
import { session } from '../lib/auth.js'
import { formatAmount, formatDateLong, formatNumber, percent } from '../lib/format.js'
import PageState from '../components/PageState.vue'
import StrategyCard from '../components/charts/StrategyCard.vue'
import WorldMapCard from '../components/charts/WorldMapCard.vue'
import KeyFigures from '../components/KeyFigures.vue'
import { usePageModel } from '../composables/usePageModel.js'
import ConversionNote from '../components/ConversionNote.vue'
import { buildStrategy } from '../lib/strategy.js'
import { setKnownFunds } from '../lib/knownFunds.js'

const { t } = useI18n()

const scopeChoice = ref(undefined) // undefined = choix par défaut (PEA et CTO s'ils existent)
const funds = ref([]) // GET /api/funds/ : indices connus et leur composition

// stock est facultative (une table absente n'empêche pas la page de s'afficher), mais la page attend sa réponse
// pour ne pas afficher un instant des anneaux sans secteur
const { status, model, error, missingTable, tables, reload } = usePageModel({
  required: ['portfolio'],
  optional: ['stock'],
  waitOptional: true,
  build: ({ portfolio, stock }) => buildStrategy(portfolio, stock, scopeChoice.value, funds.value),
})

// Carte et anneaux masquables pour tous par le propriétaire (rubrique Visibility, lib/hiddenCharts.js)
const showMap = computed(() => Boolean(model.value?.map) && isChartVisible('strategy-map'))
const rings = computed(() => (model.value?.charts ?? []).filter((chart) => isChartVisible(`strategy-${chart.key}`)))

// Composition des indices suivis par les ETF : lue à l'ouverture, relue chez iShares par le bouton. Sans elle (erreur,
// rien encore en base), les ETF restent en « Non renseigné » pour le pays et le secteur, la page s'affiche quand même.
async function loadFunds() {
  try {
    funds.value = (await getFunds()).funds ?? []
  } catch {
    funds.value = []
  }
  setKnownFunds(funds.value) // la même pour Envelopes (lib/knownFunds.js)
}
onMounted(loadFunds)

const refreshing = ref(false)
const fundsError = ref('')
async function refreshEtf() {
  refreshing.value = true
  fundsError.value = ''
  try {
    const body = await refreshFunds()
    funds.value = body.funds ?? funds.value
    setKnownFunds(funds.value)
    if (body.error) fundsError.value = apiMessage(body.error, {}, body.error)
  } catch (err) {
    fundsError.value = err.message
  } finally {
    refreshing.value = false
  }
}
// Date de la composition la plus récente en base
const fundsAsOf = computed(() =>
  funds.value.map((fund) => fund.as_of).filter(Boolean).sort().at(-1) ?? '',
)
const { portfolio } = tables

const figures = computed(() => {
  const f = model.value?.figures
  if (status.value !== 'ready' || !f) return []
  const none = t('strategyPage.figures.none')
  return [
    { key: 'total', label: t('strategyPage.figures.total'), value: formatAmount(f.total), hint: model.value.scopeLabel || t('strategyPage.figures.allScopes') },
    { key: 'lines', label: t('strategyPage.figures.lines'), value: formatNumber(f.lines), hint: t('strategyPage.figures.linesHint') },
    {
      key: 'country',
      label: t('strategyPage.figures.country'),
      value: f.country?.name ?? '–',
      hint: f.country
        ? t('strategyPage.figures.countryHint', { share: percent(f.country.share), unplaced: percent(f.unplacedShare ?? 0) })
        : t('strategyPage.figures.noColumn', { column: 'Area' }),
    },
    {
      key: 'sector',
      label: t('strategyPage.figures.sector'),
      value: f.sector?.name ?? '–',
      hint: f.sector ? t('strategyPage.figures.sectorHint', { share: percent(f.sector.share) }) : none,
    },
  ]
})

const subtitle = computed(
  () => (status.value === 'ready' && model.value.subtitle) || t('strategyPage.defaultSubtitle'),
)

// Le sélecteur lit le choix effectif (celui par défaut tant qu'on n'a rien choisi)
const scope = computed({
  get: () => model.value?.scope ?? 'all',
  set: (value) => {
    scopeChoice.value = value
  },
})

// Dans le menu de gauche : le total, puis le poids du premier pays, du premier secteur et de la plus grosse ligne
useSideFigures(() => {
  const f = model.value?.figures
  const [total, , country, sector] = figures.value
  if (!f || !total) return null
  const share = (item, part, label) =>
    part && { key: item, label: t('sideFigures.weighted', { label, name: part.name }), value: percent(part.share) }
  return {
    period: total.hint,
    rows: [
      sideRow(total),
      share('country', f.country, country.label),
      share('sector', f.sector, sector.label),
      share('top', f.top, t('sideFigures.top')),
    ].filter(Boolean),
  }
})
</script>
