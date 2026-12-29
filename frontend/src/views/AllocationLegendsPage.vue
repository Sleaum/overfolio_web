<!--
  Explore, « Allocation », onglet Legends (/explore/legends, ExploreLayout.vue) : ce que de grands investisseurs
  détiennent en actions américaines, d'après leurs déclarations trimestrielles à la SEC.
  1. Une carte par investisseur (montant, nombre de sociétés, poids des dix premières lignes) : elle choisit celui qui
     est détaillé dessous. Sur téléphone, les cartes défilent sur le côté.
  2. Ses dix premières lignes, ce qui a changé dans le trimestre, et ce que tu as en commun avec lui (facultatif : table
     portfolio, sans ton patrimoine d'usage).
  3. Les sociétés les plus partagées entre ces investisseurs.
  Données : GET /api/legends/ (backend/legends) ; calculs dans lib/legends.js ; textes dans la rubrique legendsPage.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.legends') }}</h1>
      <p class="mt-2 text-ink-2">{{ t('legendsPage.lead') }}</p>
      <p v-if="period" class="mt-2 text-sm text-ink-3">{{ dateLine }}</p>
    </header>

    <div v-if="status === 'loading'" role="status" class="mt-8 h-72 rounded-xl bg-wash motion-safe:animate-pulse">
      <span class="sr-only">{{ t('chartUi.loadingData') }}</span>
    </div>

    <div v-else-if="status === 'error'" role="alert" class="mt-8 rounded-xl border border-danger-line bg-danger-wash p-5">
      <p class="font-semibold text-danger">{{ t('chartUi.loadErrorTitle') }}</p>
      <p class="mt-1 text-ink">{{ message }}</p>
      <AppButton class="mt-4" variant="secondary" size="sm" @click="load">{{ t('chartUi.retry') }}</AppButton>
    </div>

    <template v-else>
      <p v-if="body.error" role="status" class="mt-6 rounded-lg border border-line bg-wash px-4 py-3 text-ink-2">{{ apiMessage(body.error) }}</p>

      <!-- 1. Les investisseurs -->
      <ul :aria-label="t('legendsPage.investors')" class="-mx-5 mt-8 flex gap-3 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:p-0 xl:grid-cols-4">
        <li v-for="investor in investors" :key="investor.key" class="w-60 shrink-0 md:w-auto">
          <button
            type="button"
            :aria-pressed="investor.key === chosen.key"
            class="flex h-full w-full flex-col rounded-xl border p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
            :class="investor.key === chosen.key ? 'border-accent bg-accent-wash ring-1 ring-accent' : 'border-line bg-paper shadow-soft hover:border-line-strong'"
            @click="selected = investor.key"
          >
            <span class="flex items-center gap-3">
              <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-sm font-semibold text-on-accent" aria-hidden="true">{{ initials(investor.name) }}</span>
              <span class="min-w-0">
                <span class="block font-semibold text-ink">{{ investor.name }}</span>
                <span class="block text-xs text-ink-3">{{ investor.firm }}</span>
              </span>
            </span>
            <span class="mt-3 flex w-full justify-between gap-2 text-sm font-semibold text-ink">
              <span>{{ dollars(investor.total) }}</span>
              <span>{{ t('legendsPage.companies', { count: investor.positions.length }, investor.positions.length) }}</span>
            </span>
            <span class="mt-2 block h-1.5 w-full rounded-full bg-line" aria-hidden="true">
              <span class="block h-full rounded-full bg-accent" :style="{ width: `${topShare(investor) * 100}%` }"></span>
            </span>
            <span class="mt-1 block text-xs text-ink-3">{{ t('legendsPage.topShare', { share: wholePercent(topShare(investor)) }) }}</span>
            <span class="mt-2 block text-xs text-ink-2">{{ investor.positions.slice(0, 3).map((position) => position.name).join(' · ') }}</span>
          </button>
        </li>
      </ul>

      <!-- 2. L'investisseur choisi -->
      <section aria-labelledby="titre-investisseur" class="mt-6 rounded-xl border border-line bg-paper shadow-soft">
        <header class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-investisseur" class="text-h3 text-ink">{{ chosen.name }} · {{ chosen.firm }}</h2>
          <p class="mt-1 text-sm text-ink-2">
            {{ t('legendsPage.declared', { date: formatDateLong(chosen.period), filed: formatDateLong(chosen.filed) }) }}
            <a :href="chosen.url" target="_blank" rel="noopener" class="font-medium text-accent underline-offset-4 hover:underline">{{ t('legendsPage.filings') }}</a>
          </p>
          <p v-if="chosen.key === 'buffett'" class="mt-1 text-sm text-ink-3">{{ t('legendsPage.buffettNote') }}</p>
        </header>

        <div class="grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div class="p-4 sm:p-6">
            <h3 class="text-sm font-semibold text-ink">{{ t('legendsPage.topTitle', { count: topPositions.length }) }}</h3>
            <table class="mt-3 w-full text-sm">
              <thead class="sr-only">
                <tr>
                  <th scope="col">{{ t('legendsPage.columns.company') }}</th>
                  <th scope="col">{{ t('legendsPage.columns.share') }}</th>
                  <th scope="col">{{ t('legendsPage.columns.move') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="position in topPositions" :key="position.id">
                  <th scope="row" class="py-1.5 pr-3 text-left font-normal text-ink">
                    {{ position.name }}
                    <span v-if="isYours(position)" :class="YOURS">{{ t('legendsPage.yours') }}</span>
                  </th>
                  <td class="w-[45%] py-1.5">
                    <span class="flex items-center gap-2">
                      <span class="block h-3.5 min-w-[2px] rounded-r bg-accent" :style="{ width: `${(position.share / topPositions[0].share) * 65}%` }" aria-hidden="true"></span>
                      <span class="tabular-nums text-ink">{{ percent(position.share) }}</span>
                    </span>
                  </td>
                  <td class="hidden py-1.5 pl-3 text-right text-ink-2 sm:table-cell">{{ moveText(position) }}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="border-t border-line p-4 sm:p-6 lg:border-l lg:border-t-0">
            <h3 class="text-sm font-semibold text-ink">{{ t('legendsPage.movesTitle') }}</h3>
            <ul v-if="changes.list.length" class="mt-3 space-y-2 text-sm">
              <li v-for="item in changes.list" :key="item.id" class="flex items-baseline gap-3">
                <span class="w-4 shrink-0 text-center font-semibold text-ink-3" aria-hidden="true">{{ SIGNS[item.move] }}</span>
                <span class="min-w-0 flex-1 text-ink">{{ item.name }}</span>
                <span class="shrink-0 text-right text-ink-2">{{ moveText(item) }}</span>
              </li>
            </ul>
            <p v-else class="mt-3 text-sm text-ink-2">{{ t(chosen.previous ? 'legendsPage.noMoves' : 'legendsPage.noPrevious') }}</p>
            <p v-if="changes.more" class="mt-2 text-sm text-ink-3">{{ t('legendsPage.moreMoves', { count: changes.more }, changes.more) }}</p>

            <div v-if="yours.total > 0" class="mt-5 rounded-lg px-4 py-3 text-sm" :class="common.positions.length ? 'bg-success-wash' : 'bg-wash'" data-testid="legends-common">
              <p class="font-semibold text-ink">{{ common.positions.length ? t('legendsPage.common.title', { count: common.positions.length }, common.positions.length) : t('legendsPage.common.noneTitle') }}</p>
              <p class="mt-1 text-ink-2">
                <template v-if="common.positions.length">{{ t('legendsPage.common.text', { names: listNames(common.positions), theirs: percent(common.theirs), yours: percent(common.yours) }) }}</template>
                <template v-else>{{ t('legendsPage.common.none') }}</template>
              </p>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. Les plus partagées -->
      <section aria-labelledby="titre-partagees" class="mt-6 rounded-xl border border-line bg-paper shadow-soft">
        <header class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-partagees" class="text-h3 text-ink">{{ t('legendsPage.sharedTitle') }}</h2>
          <p class="mt-1 text-sm text-ink-2">{{ t('legendsPage.sharedLead') }}</p>
        </header>
        <ul class="space-y-3 p-4 text-sm sm:p-6">
          <li v-for="entry in shared" :key="entry.position.id" class="flex flex-wrap items-center gap-x-6 gap-y-1 sm:flex-nowrap">
            <span class="w-full shrink-0 text-ink sm:w-52">
              {{ entry.position.name }}
              <span v-if="isYours(entry.position)" :class="YOURS">{{ t('legendsPage.yours') }}</span>
            </span>
            <span class="flex shrink-0 gap-1.5" aria-hidden="true">
              <span v-for="investor in investors" :key="investor.key" class="h-3 w-3 rounded-full" :class="entry.holders.includes(investor.key) ? 'bg-accent' : 'bg-line'"></span>
            </span>
            <span class="text-ink-2">{{ t('legendsPage.sharedBy', { count: entry.holders.length, total: investors.length, names: holderNames(entry) }) }}</span>
          </li>
        </ul>
      </section>
    </template>

    <section class="mt-10 max-w-3xl text-ink-2" aria-labelledby="titre-legendes-sources">
      <h2 id="titre-legendes-sources" class="text-h3 text-ink">{{ t('macroBoard.sourcesTitle') }}</h2>
      <p class="mt-3">
        <a href="https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">{{ t('legendsPage.source') }}</a>
        <span v-if="body?.updated"> · {{ t('legendsPage.checkedOn', { date: formatDateLong(body.updated) }) }}</span>
      </p>
      <ul class="mt-4 list-disc space-y-1 pl-5">
        <li v-for="limit in tList('legendsPage.limits')" :key="limit">{{ limit }}</li>
      </ul>
      <p class="mt-4">
        {{ t('legendsPage.further') }}
        <a href="https://www.dataroma.com/m/managers.php" target="_blank" rel="noopener" class="font-semibold text-accent underline-offset-4 hover:underline">Dataroma</a>
      </p>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
import { useTable } from '../composables/useTable.js'
import { tList } from '../i18n/index.js'
import { apiMessage, getLegends } from '../lib/api.js'
import { formatChange, formatDateLong, formatDecimal, percent } from '../lib/format.js'
import { dollars, inCommon, isSame, mostShared, moves, nextFiling, TOP, topShare, yourLines } from '../lib/legends.js'
import { usageSubtypes, withoutUsage } from '../lib/usageWealth.js'

const { t, locale } = useI18n()

const YOURS = 'ml-1.5 inline-block rounded bg-success-wash px-1.5 text-xs font-semibold text-success'
const SIGNS = { new: '+', add: '↑', cut: '↓', sold: '×' }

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

const investors = computed(() => body.value?.investors ?? [])
const selected = ref('')
const chosen = computed(() => investors.value.find((investor) => investor.key === selected.value) ?? investors.value[0])
const topPositions = computed(() => chosen.value.positions.slice(0, TOP))
const changes = computed(() => moves(chosen.value))
const shared = computed(() => mostShared(investors.value))

// Date des positions : le trimestre le plus récent ; un investisseur en retard garde la sienne sur sa fiche
const period = computed(() => investors.value.map((investor) => investor.period).sort().at(-1))
const dateLine = computed(() => {
  const next = nextFiling(period.value)
  const line = t('legendsPage.period', { date: formatDateLong(period.value) })
  return next > new Date().toISOString().slice(0, 10) ? `${line} ${t('legendsPage.next', { date: formatDateLong(next) })}` : line
})

// Tes placements, sans ton patrimoine d'usage
const portfolio = useTable('portfolio')
const yours = computed(() => yourLines(withoutUsage(portfolio.data.value, usageSubtypes.value)))
const isYours = (position) => yours.value.lines.some((line) => isSame(line, position))
const common = computed(() => inCommon(chosen.value, yours.value))

const initials = (name) => name.split(' ').slice(0, 2).map((word) => word[0]).join('')
const wholePercent = (fraction) => percent(Math.round(fraction * 100) / 100)
const listNames = (positions) => new Intl.ListFormat(locale.value).format(positions.map((position) => position.name))
const holderNames = (entry) => listNames(investors.value.filter((investor) => entry.holders.includes(investor.key)))

/** « +12 % d'actions », « Actions ×3,3 », « Nouvelle », « Vendue », « Inchangée ». */
function moveText({ move, change }) {
  if (!move) return ''
  if (move === 'add' && change >= 1) return t('legendsPage.moves.times', { factor: formatDecimal(1 + change) })
  if (move === 'add' || move === 'cut') return t('legendsPage.moves.shares', { change: formatChange(change) })
  return t(`legendsPage.moves.${move}`)
}
</script>
