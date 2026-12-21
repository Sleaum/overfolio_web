<!--
  Page « Demo » de la rubrique GoogleSheet (/googlesheet/demo) : essayer Charts avec une feuille de démo, avant (ou
  sans) brancher la sienne. Profils types aux données fictives (backend/demo/profiles.py), reçus par GET /api/demo/ :
  montants du dernier relevé, répartition par type d'actif, onglets remplis, page de Charts à voir d'abord.
  Textes des profils : rubrique demo.profiles des fichiers de langue ; filtres par situation (DEMO_GROUPS).
  Un clic sur la carte d'un profil (son nom est un bouton étendu à toute la carte) la choisit (contour bleu) et montre
  les premières lignes de son onglet portfolio, tel que le serveur le lit (GET /api/demo/<profil>/data/portfolio/).
  « Explorer Charts », au-dessus des cartes, lance la démo du profil choisi (lib/demo.js : Charts lit alors la feuille
  du profil) et ouvre sa page conseillée. Ouverte aux membres (lib/access.js).
  Pendant la démo, Simulation, Models, Macro et Resources sont fermés (lib/demo.js) : l'encadré « Démo en cours » le dit,
  et nomme la rubrique demandée quand la garde du routeur y mène (?locked=simulation…).
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.sheetDemo') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('demo.lead') }}</p>
    </header>

    <!-- Démo en cours ; arrivée d'une rubrique fermée pendant la démo (?locked=simulation… : garde de lib/access.js) -->
    <div v-if="demoProfile" class="mt-6 flex max-w-3xl flex-wrap items-center gap-x-5 gap-y-3 rounded-lg border border-line-strong bg-accent-wash px-4 py-3" role="status" data-testid="demo-active">
      <div class="min-w-0 flex-1 basis-60">
        <p v-if="lockedMenu" class="font-semibold text-ink" data-testid="demo-locked">{{ t('demo.locked.page', { menu: lockedMenu }) }}</p>
        <p class="text-ink">{{ t('demo.active', { profile: profileName(demoProfile) }) }}</p>
        <p class="mt-1 text-sm text-ink-2">{{ t('demo.locked.note') }}</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <AppButton size="sm" variant="secondary" @click="stopDemo">{{ t('demo.banner.leave') }}</AppButton>
      </div>
    </div>

    <!-- Filtres par situation, et Explorer Charts avec le profil choisi (carte au contour bleu) -->
    <div class="mt-8 flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap gap-2" role="group" :aria-label="t('demo.filtersLabel')">
        <button
          v-for="item in filters"
          :key="item.key"
          type="button"
          :aria-pressed="item.key === filter"
          class="rounded-full border px-3.5 py-1.5 text-sm transition-colors"
          :class="item.key === filter ? 'border-accent bg-accent-wash font-semibold text-accent' : 'border-line-strong bg-paper text-ink hover:bg-wash'"
          @click="filter = item.key"
        >
          {{ item.label }}
        </button>
      </div>
      <AppButton
        :disabled="!selectedCard"
        :aria-label="selectedCard ? t('demo.exploreProfile', { profile: profileName(selectedCard.id) }) : undefined"
        data-testid="demo-explore"
        @click="explore(selectedCard)"
      >
        {{ t('demo.explore') }}
      </AppButton>
    </div>

    <p v-if="loading" role="status" class="mt-6 rounded-lg bg-wash p-6 text-ink-2 motion-safe:animate-pulse">{{ t('demo.loading') }}</p>
    <div v-else-if="error" role="alert" class="mt-6 rounded-lg border border-danger-line bg-danger-wash p-5">
      <p class="font-semibold text-danger">{{ t('demo.loadError') }}</p>
      <p class="mt-1 text-ink">{{ error }}</p>
      <AppButton class="mt-4" variant="secondary" size="sm" @click="load">{{ t('chartUi.retry') }}</AppButton>
    </div>

    <!-- Profils -->
    <ul v-else class="mt-6 grid gap-4 sm:grid-cols-2 2xl:grid-cols-3" data-testid="demo-profiles">
      <li
        v-for="card in cards"
        :key="card.id"
        class="relative flex cursor-pointer flex-col gap-3 rounded-xl border bg-paper p-5 transition-colors duration-150"
        :class="card.id === selected ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-line-strong'"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="text-lg font-semibold text-ink">
              <!-- Toute la carte est cliquable : ce bouton s'étend sur elle (after:inset-0) et montre l'aperçu.
                   Carte choisie : contour bleu épais (bordure + anneau, sans décaler le contenu), qui reste au survol -->
              <button
                type="button"
                class="text-left after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent"
                :aria-pressed="card.id === selected"
                :data-testid="`demo-card-${card.id}`"
                @click="selected = card.id"
              >
                {{ profileName(card.id) }}
              </button>
              <span v-if="card.id === demoProfile" class="ml-2 rounded-md bg-accent px-1.5 py-0.5 align-middle text-xs font-semibold text-on-accent">{{ t('demo.current') }}</span>
            </h2>
            <p class="text-sm text-ink-3">{{ t(`demo.profiles.${card.id}.who`) }}</p>
          </div>
          <div class="shrink-0 text-right">
            <p class="text-lg font-semibold tabular-nums text-ink">{{ money(card.net, 'EUR') }}</p>
            <p class="text-xs text-ink-3">{{ t('demo.net') }}</p>
          </div>
        </div>

        <div class="flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" :aria-label="card.allocationLabel">
          <span v-for="part in card.allocation" :key="part.asset" class="h-full" :style="{ width: `${part.share * 100}%`, backgroundColor: seriesColor(part.color) }" />
        </div>
        <ul class="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2" aria-hidden="true">
          <li v-for="part in card.allocation" :key="part.asset" class="flex items-center gap-1.5">
            <span class="h-2 w-2 rounded-sm" :style="{ backgroundColor: seriesColor(part.color) }" />{{ part.label }} {{ percent(part.share) }}
          </li>
        </ul>

        <p class="text-sm leading-relaxed text-ink-2">{{ t(`demo.profiles.${card.id}.story`) }}</p>
        <p v-if="card.liabilities < 0" class="text-xs text-ink-3">
          {{ t('demo.grossNet', { gross: money(card.assets, 'EUR'), debts: money(-card.liabilities, 'EUR') }) }}
        </p>

        <ul class="flex flex-wrap gap-1.5" :aria-label="t('demo.tabsLabel')">
          <li v-for="tab in card.tabs" :key="tab" class="rounded border border-line bg-wash px-1.5 py-0.5 font-mono text-xs text-ink-2">{{ tab }}</li>
        </ul>
        <p class="text-xs text-ink-3">{{ t('demo.meta', { months: card.months, lines: card.lines }) }}</p>
        <p class="text-sm text-ink-2">
          {{ t('demo.highlight') }} <span class="font-semibold text-ink">{{ highlightName(card.highlight) }}</span>
        </p>
      </li>
    </ul>

    <!-- Aperçu de l'onglet portfolio du profil choisi -->
    <section v-if="selected" class="mt-8 rounded-xl border border-line bg-paper p-5" aria-live="polite" data-testid="demo-preview">
      <h2 class="text-h3 text-ink">{{ t('demo.previewTitle', { profile: profileName(selected) }) }}</h2>
      <p class="mt-1 text-sm text-ink-3">{{ t('demo.previewText') }}</p>
      <p v-if="preview.loading" role="status" class="mt-4 text-ink-2">{{ t('demo.loading') }}</p>
      <p v-else-if="preview.error" role="alert" class="mt-4 text-danger">{{ preview.error }}</p>
      <div v-else-if="preview.rows.length" class="mt-4 overflow-x-auto">
        <table class="w-full min-w-[36rem] border-collapse text-sm">
          <thead>
            <tr class="text-left font-mono text-xs text-ink-3">
              <th v-for="column in PREVIEW_COLUMNS" :key="column" scope="col" class="border-b border-line-strong px-2.5 py-2 font-medium" :class="column === AMOUNT ? 'text-right' : ''">
                {{ column }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, index) in preview.rows" :key="index">
              <td v-for="column in PREVIEW_COLUMNS" :key="column" class="border-b border-line px-2.5 py-2 text-ink" :class="column === AMOUNT ? 'text-right tabular-nums' : ''">
                {{ column === AMOUNT ? previewAmount(row) : row[column] }}
              </td>
            </tr>
          </tbody>
        </table>
        <p v-if="preview.more" class="mt-2 text-xs text-ink-3">{{ t('demo.previewMore', { count: preview.more }) }}</p>
      </div>
    </section>

    <p class="mt-8 max-w-3xl text-sm text-ink-3">{{ t('demo.disclaimer') }}</p>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import AppButton from '../components/ui/AppButton.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { getDemoTable, listDemoProfiles } from '../lib/api.js'
import { DEMO_GROUPS, DEMO_IDS, DEMO_LOCKED_MENU, demoProfile, demoStartPath, startDemo, stopDemo } from '../lib/demo.js'
import { capitalize, money, percent } from '../lib/format.js'
import { assignAssetColors, seriesColor } from '../lib/palette.js'

const { t } = useI18n()
const router = useRouter()

const AMOUNT = 'Assets Master Currency'
const LIABILITIES = 'Liabilities Master Currency'
const PREVIEW_COLUMNS = ['Instrument', 'Envelope', 'Asset', AMOUNT]
const PREVIEW_ROWS = 8

const profiles = ref([])
const loading = ref(true)
const error = ref('')
const filter = ref('all')
const selected = ref(demoProfile.value)

const profileName = (id) => t(`demo.profiles.${id}.name`)
// Rubrique fermée d'où vient la garde du routeur (?locked=simulation…), seulement pendant la démo
const route = useRoute()
const lockedMenu = computed(() => {
  const key = typeof route.query.locked === 'string' ? route.query.locked : ''
  return demoProfile.value && DEMO_LOCKED_MENU[key] ? MENU_NAMES[DEMO_LOCKED_MENU[key]] : ''
})
const highlightName = (key) => MENU_NAMES[key] ?? MENU_NAMES.charts

const filters = computed(() => [
  { key: 'all', label: t('demo.filters.all') },
  ...DEMO_GROUPS.map((key) => ({ key, label: t(`demo.filters.${key}`) })),
])

// Profils connus du site (ceux qui ont leurs textes), dans l'ordre du serveur, avec leurs couleurs d'actifs
const cards = computed(() =>
  profiles.value
    .filter((item) => DEMO_IDS.includes(item.id) && (filter.value === 'all' || item.group === filter.value))
    .map((item) => {
      const { colors } = assignAssetColors(item.allocation.map((part) => part.asset))
      const allocation = item.allocation.map((part) => ({
        asset: part.asset,
        label: capitalize(part.asset),
        share: item.assets > 0 ? part.amount / item.assets : 0,
        color: colors.get(part.asset)?.color,
      }))
      return {
        ...item,
        allocation,
        allocationLabel: allocation.map((part) => `${part.label} ${percent(part.share)}`).join(', '),
      }
    }),
)

// Profil choisi (contour bleu), même masqué par un filtre : c'est lui qu'Explorer Charts lance
const selectedCard = computed(() => profiles.value.find((item) => item.id === selected.value && DEMO_IDS.includes(item.id)))

async function load() {
  loading.value = true
  error.value = ''
  try {
    profiles.value = (await listDemoProfiles()).profiles ?? []
    if (!selected.value) selected.value = profiles.value.find((item) => DEMO_IDS.includes(item.id))?.id ?? ''
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

function explore(card) {
  if (!card) return
  startDemo(card.id)
  router.push(demoStartPath(card.highlight))
}

// Aperçu : premières lignes de portfolio, montants en euros (comme les cartes)
const preview = reactive({ loading: false, error: '', rows: [], more: 0 })
let lastPreview = 0

async function loadPreview(id) {
  if (!id) return
  const request = ++lastPreview
  Object.assign(preview, { loading: true, error: '', rows: [], more: 0 })
  try {
    const table = await getDemoTable(id, 'portfolio')
    if (request !== lastPreview) return
    const rows = table.rows ?? []
    Object.assign(preview, { rows: rows.slice(0, PREVIEW_ROWS), more: Math.max(rows.length - PREVIEW_ROWS, 0) })
  } catch (err) {
    if (request === lastPreview) preview.error = err.message
  } finally {
    if (request === lastPreview) preview.loading = false
  }
}

const previewAmount = (row) => money(row[AMOUNT] ?? row[LIABILITIES], 'EUR')

// Un profil choisi après le chargement (le premier, par défaut) charge son aperçu ; celui de la démo en cours, dès l'ouverture
watch(selected, loadPreview)
onMounted(() => {
  load()
  loadPreview(selected.value)
})
</script>
