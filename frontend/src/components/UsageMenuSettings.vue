<!--
  Menu de Charts (sous Snapshot, Flow, Performance…), sur toutes ses pages : « Financier ou usage », ce qui compte comme
  patrimoine d'usage. En tête, la barre et le montant de chaque côté. Puis chaque type d'actif, et dessous, en retrait,
  ses sous-types (lib/usageTable.js), chacun avec deux boutons (ui/SideSwitch.vue) : financier (courbe, bleu) ou usage
  (maison, jaune). Les boutons d'un type d'actif valent pour tous ses sous-types ; aucun n'est allumé quand ils sont
  partagés. Cliquer sur le nom d'un sous-type déplie ce qu'il contient et, s'il y en a une (petit « i », ou triangle pour
  un choix inhabituel), sa remarque : il suit un bien d'usage (son prêt, rangé dans le même compte), il est d'usage par
  défaut… Le mettre en financier l'en détache (choosePairs de lib/usageWealth.js).
  Le choix est gardé sur le profil (usage_subtypes, par paire « type d'actif › sous-type ») et vaut pour Snapshot,
  Performance, Annual review, l'écart à ta cible, les alertes et Plan > Allocation.
  Montants : bruts ou nets selon le bouton Brut / Net du menu ; nets sur les pages qu'il ne change pas (Performance…).
  Ouvert sur grand écran, sauf si tu l'as replié (préférence usageMenu) ; replié sur petit écran (menu en onglets).
  Ancre #patrimoine-usage : un lien vers elle (Performance, Annual review, Plan > Allocation…) l'ouvre.
-->
<template>
  <details
    v-if="table?.assets.length"
    id="patrimoine-usage"
    class="mt-6 scroll-mt-24 lg:px-3"
    :open="open"
    data-testid="usage-menu"
    @toggle="onToggle"
  >
    <summary class="cursor-pointer select-none text-xs font-semibold uppercase tracking-wide text-ink-3 hover:text-ink">
      {{ t('usageWealth.chooseTitle') }}
    </summary>

    <!-- Les deux côtés : barre (sauf si un montant net est négatif), icône, nom et montant -->
    <div class="mt-3 max-w-md">
      <div v-if="shares" class="flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true" data-testid="usage-menu-bar">
        <div class="h-full bg-accent" :style="{ width: `${(shares.financial * 100).toFixed(2)}%` }"></div>
        <div class="h-full flex-1 bg-usage"></div>
      </div>
      <dl class="mt-2 space-y-1 text-sm">
        <div v-for="item in sides" :key="item.side" class="flex items-center justify-between gap-2" :data-testid="`usage-menu-${item.side}`">
          <dt class="flex items-center gap-1.5 font-medium" :class="item.color"><SideIcon :side="item.side" />{{ item.label }}</dt>
          <dd class="tabular-nums text-ink">{{ formatAmount(item.amount) }}</dd>
        </div>
      </dl>
    </div>

    <ul class="mt-3 max-w-md">
      <li v-for="group in table.assets" :key="group.asset" class="border-t border-line py-2" :data-testid="`usage-asset-${group.asset}`">
        <!-- Type d'actif : ses boutons valent pour tous ses sous-types -->
        <div class="flex items-center gap-2 py-1">
          <span class="min-w-0 flex-1">
            <span class="block break-words text-sm font-semibold text-ink">{{ group.asset || t('data.unknown') }}</span>
            <span class="block text-xs tabular-nums text-ink-3">{{ formatAmount(group.amount) }}</span>
          </span>
          <SideSwitch :side="group.side" :name="group.asset || t('data.unknown')" @choose="choose(group.subs, $event)" />
        </div>

        <!-- Ses sous-types, en retrait ; le nom déplie le contenu et la remarque -->
        <ul class="pl-2">
          <li v-for="item in group.subs" :key="keyOf(item)" :data-testid="`usage-sub-${group.asset}-${item.sub}`">
            <div class="flex items-center gap-2 py-1">
              <button
                type="button"
                class="group/name min-w-0 flex-1 rounded text-left"
                :aria-expanded="opened.has(keyOf(item))"
                :aria-controls="opened.has(keyOf(item)) ? detailId(item) : undefined"
                :title="contents(item)"
                @click="toggleDetail(item)"
              >
                <span class="flex items-center gap-1 text-sm text-ink">
                  <span class="min-w-0 truncate group-hover/name:underline group-hover/name:underline-offset-4">{{ item.sub || t('usageWealth.noSub') }}</span>
                  <svg
                    v-if="item.warn || item.follows || item.byDefault"
                    viewBox="0 0 24 24"
                    class="h-3.5 w-3.5 shrink-0"
                    :class="item.warn ? 'text-warning' : 'text-ink-3'"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                    :data-testid="item.warn ? 'usage-warn' : 'usage-info'"
                  >
                    <path v-if="item.warn" d="M12 4 2.8 20h18.4L12 4ZM12 10v4.5M12 17.3v.1" />
                    <path v-else d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 11v5M12 7.7v.1" />
                  </svg>
                </span>
                <span class="block text-xs tabular-nums text-ink-3">{{ formatAmount(item.amount) }}</span>
              </button>
              <SideSwitch :side="item.side" :name="`${group.asset} › ${item.sub || t('usageWealth.noSub')}`" @choose="choose([item], $event)" />
            </div>
            <div v-if="opened.has(keyOf(item))" :id="detailId(item)" class="space-y-0.5 pb-2 text-xs text-ink-3" data-testid="usage-detail">
              <p class="break-words">{{ contents(item) }}</p>
              <p v-if="item.follows || item.byDefault">{{ followText(item) }}</p>
              <p v-if="item.warn" class="text-warning">
                {{ t(item.usual === 'financial' ? 'usageWealth.warnFinancial' : 'usageWealth.warnUsage') }}
              </p>
            </div>
          </li>
        </ul>
      </li>
    </ul>

    <div class="max-w-md border-t border-line pt-3 text-xs text-ink-3">
      <p class="flex items-baseline justify-between gap-2 text-sm font-semibold text-ink">
        <span>{{ t(mode === 'net' ? 'usageWealth.tableAmountNet' : 'usageWealth.tableAmountGross') }}</span>
        <span class="tabular-nums">{{ formatAmount(table.total) }}</span>
      </p>
      <p v-if="usageSetting.error.value" role="alert" class="mt-2 text-danger">{{ usageSetting.error.value }}</p>
      <p class="mt-2">{{ t('usageWealth.tableNote') }}</p>
    </div>
  </details>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import SideIcon from './ui/SideIcon.vue'
import SideSwitch from './ui/SideSwitch.vue'
import { useTable } from '../composables/useTable.js'
import { FIXED_AMOUNT_PAGES, amountMode } from '../lib/amounts.js'
import { formatAmount } from '../lib/format.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { usageTable } from '../lib/usageTable.js'
import { choosePairs, usageSetting, usageSubtypes } from '../lib/usageWealth.js'

const props = defineProps({
  page: { type: String, default: '' }, // clé de menu de la page ouverte (Charts), pour les montants
})

const { t } = useI18n()
const route = useRoute()

// Table portfolio de ta feuille (ou de la feuille de démo : GraphiquesLayout.vue fournit le profil)
const portfolio = useTable('portfolio')

const mode = computed(() => (FIXED_AMOUNT_PAGES[props.page] ? 'net' : amountMode.value))
// Sans colonne Sub Asset, rien à choisir : pas de panneau
const table = computed(() => (portfolio.data.value ? usageTable(portfolio.data.value, usageSubtypes.value, mode.value) : null))

// En tête : le montant de chaque côté et sa part (pas de part quand un montant net est négatif)
const sides = computed(() => [
  { side: 'financial', label: t('usageWealth.sideFinancial'), amount: table.value.financial, color: 'text-accent' },
  { side: 'usage', label: t('usageWealth.sideUsage'), amount: table.value.usage, color: 'text-usage-ink' },
])
const shares = computed(() => {
  const { financial, usage, total } = table.value
  return financial >= 0 && usage >= 0 && total > 0 ? { financial: financial / total, usage: usage / total } : null
})

// Sous-types dépliés : leur contenu et leur remarque
const opened = ref(new Set())
const keyOf = (item) => `${item.asset}›${item.sub}`
const detailId = (item) => `usage-detail-${keyOf(item).replace(/[^\p{L}\p{N}]+/gu, '-')}`
function toggleDetail(item) {
  const next = new Set(opened.value)
  if (!next.delete(keyOf(item))) next.add(keyOf(item))
  opened.value = next
}

// Ouvert sur grand écran (menu en colonne) sauf s'il a été replié ; replié sur petit écran (menu en onglets)
const wide = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(min-width: 1024px)').matches)
const ANCHOR = '#patrimoine-usage'
const open = ref((wide && readPreference('usageMenu') !== 'closed') || route.hash === ANCHOR)
function onToggle(event) {
  open.value = event.target.open
  if (wide) writePreference('usageMenu', open.value ? null : 'closed')
}
// Un lien vers #patrimoine-usage l'ouvre
watch(
  () => route.hash,
  (hash) => {
    if (hash === ANCHOR) open.value = true
  },
)

// « 3 lignes · House, Car… »
const contents = (item) =>
  `${t('usageWealth.lines', { count: item.count }, item.count)}${item.examples.length ? ` · ${item.examples.join(', ')}${item.more ? '…' : ''}` : ''}`
// « Suit property : même compte (rp). » ; « En partie : … » quand une partie seulement de ses lignes le suit
// D'usage par défaut : ticker sans cotation (real estate, ta résidence) ou type depreciating (usageOwner, règles 4 et 5)
const followText = (item) => {
  if (!item.follows) return t(item.byDefault === 'type' ? 'usageWealth.byType' : 'usageWealth.byTicker')
  const { sub, envelope, part } = item.follows
  const text = t(envelope ? 'usageWealth.follows' : 'usageWealth.followsLine', { sub, envelope })
  return part ? t('usageWealth.followsPart', { text }) : text
}

// Un type d'actif choisit pour tous ses sous-types ; le choix se garde par paire « type d'actif › sous-type ». Un
// sous-type qui resterait d'usage par une autre règle (même compte qu'un bien, ticker sans cotation), mis en financier, en
// est détaché (choosePairs)
const choose = (items, usage) =>
  usageSetting.set(
    choosePairs(
      portfolio.data.value,
      usageSubtypes.value,
      items.map((item) => ({ asset: item.asset, sub: item.sub })),
      usage,
    ),
  )
</script>
