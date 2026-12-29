<!--
  Explore, « Allocation », onglet Compare (/explore/compare, ExploreLayout.vue) : ton patrimoine face aux portefeuilles
  des deux autres onglets. Sans table portfolio, la page invite à synchroniser.
  1. Face aux portefeuilles modèles (Classic) : ta répartition par type d'actif (patrimoine financier net, l'anneau de
     Snapshot) et les modèles du plus proche au plus éloigné ; celui qui est choisi est comparé famille par famille.
  2. Face aux investisseurs légendaires (Legends) : la SEC ne publie que leurs actions américaines, donc tes actions
     détenues en direct seulement (ni ETF, ni fonds) ; ils sont classés par part commune, et celui qui est choisi est
     comparé société par société.
  Calculs : lib/models.js (gap, familyRows) et lib/legends.js (yourStocks, compareLegends, companyRows) ; textes dans la rubrique comparePage.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.compare') }}</h1>
      <p class="mt-2 text-ink-2">{{ t('comparePage.lead') }}</p>
      <p class="mt-2 text-sm text-ink-3">{{ t('modelsPage.disclaimer') }}</p>
    </header>

    <div v-if="!portfolio.data.value && !portfolio.error.value" role="status" class="mt-8 h-72 rounded-xl bg-wash motion-safe:animate-pulse">
      <span class="sr-only">{{ t('modelsPage.compare.loading') }}</span>
    </div>

    <div v-else-if="!portfolio.data.value" class="mt-8 rounded-xl border border-line bg-paper p-6 shadow-soft">
      <p class="text-ink-2">{{ t('modelsPage.compare.noData') }}</p>
      <AppButton class="mt-3" :to="{ path: '/googlesheet', query: { onglet: 'portfolio' } }" variant="secondary" size="sm">
        {{ t('chartUi.openSheet') }}
      </AppButton>
    </div>

    <template v-else>
      <!-- 1. Les portefeuilles modèles -->
      <section aria-labelledby="titre-comparaison" class="mt-8 rounded-xl border border-line bg-paper shadow-soft">
        <div class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-comparaison" class="text-h3 text-ink">{{ t('modelsPage.compare.title') }}</h2>
          <p class="mt-1 text-sm text-ink-2">
            {{ t('modelsPage.compare.lead') }}
            <router-link :to="CLASSIC_PATH" class="font-medium text-accent underline-offset-4 hover:underline">{{ t('comparePage.seeModels') }}</router-link>
          </p>
          <p v-if="amountsLine" class="mt-2 text-sm text-ink-3">{{ amountsLine }}</p>
        </div>

        <p v-if="!user" class="px-4 py-6 text-ink-2 sm:px-6">{{ t('modelsPage.compare.empty') }}</p>
        <template v-else>
          <div class="grid gap-8 p-4 sm:p-6 md:grid-cols-2">
            <AssetRing
              v-if="ring"
              :parts="ring.parts"
              :total="ring.total"
              :details="ring.details"
              :caption="t('usageWealth.financial')"
              :height="300"
              stacked
              :list-label="t('modelsPage.compare.yours')"
            />
            <div>
              <h3 class="text-sm font-semibold text-ink">{{ t('comparePage.closestFirst') }}</h3>
              <ol class="mt-3 space-y-1">
                <li v-for="(item, index) in shownModels" :key="item.model.key">
                  <button type="button" :aria-pressed="item === chosenModel" :class="[ROW, item === chosenModel ? ROW_ON : ROW_OFF]" @click="modelKey = item.model.key">
                    <span class="w-5 shrink-0 text-sm tabular-nums text-ink-3">{{ index + 1 }}</span>
                    <PortfolioIcon :model="item.model.key" :label="t(`modelsPage.models.${item.model.key}.icon`)" :size="32" />
                    <span class="min-w-0 flex-1">
                      <span class="block font-semibold text-ink">{{ item.model.name }}</span>
                      <span class="block text-sm text-ink-2">{{ t('modelsPage.compare.gap', { points: Math.round(item.gap) }) }}</span>
                    </span>
                    <MiniPie :slices="slicesOf(item.model)" :size="40" />
                  </button>
                </li>
              </ol>
              <AppButton class="mt-3" variant="secondary" size="sm" :aria-expanded="allModels" @click="allModels = !allModels">
                {{ allModels ? t('comparePage.less') : t('comparePage.allModels', { count: models.length }) }}
              </AppButton>
            </div>
          </div>

          <div class="border-t border-line p-4 sm:p-6" data-testid="compare-model" aria-live="polite">
            <h3 class="mb-3 font-semibold text-ink">{{ t('comparePage.against', { name: chosenModel.model.name }) }}</h3>
            <ShareTwins class="max-w-3xl" :rows="modelRows" :row-name="t('comparePage.family')" :their-name="chosenModel.model.name" />
            <p class="mt-4 max-w-3xl text-sm text-ink-3">{{ t('modelsPage.compare.how') }}</p>
          </div>
        </template>
      </section>

      <!-- 2. Les investisseurs légendaires -->
      <section aria-labelledby="titre-legendes" class="mt-8 rounded-xl border border-line bg-paper shadow-soft">
        <div class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-legendes" class="text-h3 text-ink">{{ t('comparePage.legends.title') }}</h2>
          <p class="mt-1 text-sm text-ink-2">
            {{ t('comparePage.legends.lead') }}
            <router-link :to="LEGENDS_PATH" class="font-medium text-accent underline-offset-4 hover:underline">{{ t('comparePage.seeLegends') }}</router-link>
          </p>
          <p v-if="stocks.total > 0" class="mt-2 text-sm text-ink-3">{{ stocksLine }}</p>
        </div>

        <p v-if="!(stocks.total > 0)" class="px-4 py-6 text-ink-2 sm:px-6">{{ t('comparePage.legends.noStocks') }}</p>
        <div v-else-if="status === 'loading'" role="status" class="m-4 h-40 rounded-lg bg-wash motion-safe:animate-pulse sm:m-6">
          <span class="sr-only">{{ t('chartUi.loadingData') }}</span>
        </div>
        <div v-else-if="status === 'error'" role="alert" class="px-4 py-6 sm:px-6">
          <p class="text-ink">{{ message }}</p>
          <AppButton class="mt-3" variant="secondary" size="sm" @click="load">{{ t('chartUi.retry') }}</AppButton>
        </div>

        <div v-else-if="chosenLegend" class="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div class="p-4 sm:p-6">
            <h3 class="text-sm font-semibold text-ink">{{ t('comparePage.closestFirst') }}</h3>
            <ol class="mt-3 space-y-1">
              <li v-for="(item, index) in legends" :key="item.investor.key">
                <button type="button" :aria-pressed="item === chosenLegend" :class="[ROW, item === chosenLegend ? ROW_ON : ROW_OFF]" @click="legendKey = item.investor.key">
                  <span class="w-5 shrink-0 text-sm tabular-nums text-ink-3">{{ index + 1 }}</span>
                  <span class="min-w-0 flex-1">
                    <span class="block font-semibold text-ink">{{ item.investor.name }}</span>
                    <span class="block text-sm text-ink-2">{{ item.count ? t('comparePage.legends.overlap', { share: percent(item.overlap), count: item.count }, item.count) : t('comparePage.legends.nothing') }}</span>
                  </span>
                </button>
              </li>
            </ol>
          </div>
          <div class="border-t border-line p-4 sm:p-6 lg:border-l lg:border-t-0" data-testid="compare-legend" aria-live="polite">
            <h3 class="mb-3 font-semibold text-ink">{{ t('comparePage.against', { name: chosenLegend.investor.name }) }}</h3>
            <ShareTwins :rows="legendRows" :row-name="t('legendsPage.columns.company')" :their-name="chosenLegend.investor.name" />
            <p class="mt-3 text-sm text-ink-3">{{ t('comparePage.legends.rows') }}</p>
          </div>
        </div>
        <p class="border-t border-line px-4 py-4 text-sm text-ink-3 sm:px-6">{{ t('comparePage.legends.how') }}</p>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AssetRing from '../components/AssetRing.vue'
import MiniPie from '../components/models/MiniPie.vue'
import PortfolioIcon from '../components/models/PortfolioIcon.vue'
import ShareTwins from '../components/models/ShareTwins.vue'
import AppButton from '../components/ui/AppButton.vue'
import { useTable } from '../composables/useTable.js'
import { collectDropped } from '../lib/aggregate.js'
import { amountNote, droppedNote } from '../lib/amounts.js'
import { getLegends } from '../lib/api.js'
import { CLASSIC_PATH, LEGENDS_PATH } from '../lib/explore.js'
import { formatDateLong, percent } from '../lib/format.js'
import { companyRows, compareLegends, yourStocks } from '../lib/legends.js'
import { closestModels, familyRows, modelColors, modelSlices, userAllocation } from '../lib/models.js'
import { assetRing } from '../lib/snapshot.js'
import { usageSubtypes, withoutUsage } from '../lib/usageWealth.js'

const { t } = useI18n()

const ROW = 'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring'
const ROW_ON = 'border-accent bg-accent-wash'
const ROW_OFF = 'border-transparent hover:bg-wash'
const FIRST_MODELS = 5

const portfolio = useTable('portfolio')
// Ton patrimoine financier (sans ta résidence ni ta voiture)
const financial = computed(() => withoutUsage(portfolio.data.value, usageSubtypes.value))

// 1. Modèles : en net, comme ton plan ; un type dont les dettes dépassent les actifs est écarté et signalé
const userResult = computed(() => collectDropped(() => userAllocation(financial.value, 'net')))
const user = computed(() => userResult.value[0])
const amountsLine = computed(() => [amountNote('net'), droppedNote(userResult.value[1])].filter(Boolean).join(' '))
const ring = computed(() => (user.value ? assetRing(financial.value, 'net') : null))
const models = computed(() => (user.value ? closestModels(user.value.shares) : []))
const allModels = ref(false)
const shownModels = computed(() => (allModels.value ? models.value : models.value.slice(0, FIRST_MODELS)))
const modelKey = ref('')
const chosenModel = computed(() => shownModels.value.find((item) => item.model.key === modelKey.value) ?? models.value[0])
const modelRows = computed(() => familyRows(user.value.shares, chosenModel.value.model).map((row) => ({ ...row, label: t(row.key === 'other' ? 'comparePage.other' : `modelsPage.families.${row.key}`) })))
const colors = computed(() => modelColors())
const slicesOf = (model) => modelSlices(model, colors.value.classes)

// 2. Investisseurs légendaires
const status = ref('loading')
const message = ref('')
const body = ref(null)
async function load() {
  status.value = 'loading'
  try {
    body.value = await getLegends()
    status.value = 'ready'
  } catch (error) {
    message.value = error.message
    status.value = 'error'
  }
}
onMounted(load)

const stocks = computed(() => yourStocks(financial.value))
const legends = computed(() => compareLegends(body.value?.investors ?? [], stocks.value))
const legendKey = ref('')
const chosenLegend = computed(() => legends.value.find((item) => item.investor.key === legendKey.value) ?? legends.value[0])
const legendRows = computed(() => companyRows(chosenLegend.value.investor, stocks.value))
const stocksLine = computed(() => {
  const count = stocks.value.lines.length
  const line = t('comparePage.legends.stocks', { count, share: percent(stocks.value.share) }, count)
  return chosenLegend.value ? `${line} ${t('legendsPage.period', { date: formatDateLong(chosenLegend.value.investor.period) })}` : line
})
</script>
