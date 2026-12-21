<!--
  Menu de Charts (sous Snapshot, Flow, Performance…), sur toutes ses pages : « Ce qui compte comme patrimoine d'usage ».
  Chaque type d'actif, et dessous, en retrait, ses sous-types (lib/usageTable.js), chacun avec une case : cochée, il compte
  en usage (résidence, voiture…) ; décochée, en financier. La case d'un type d'actif coche ou décoche tous ses
  sous-types (à moitié cochée quand ils sont partagés). Un sous-type qui suit un bien d'usage (son prêt, rangé dans le même
  compte) ou qui est d'usage par défaut le dit ; le décocher l'en détache (choosePairs de lib/usageWealth.js).
  Le choix est gardé sur le profil (usage_subtypes, par paire « type d'actif › sous-type ») et vaut pour Snapshot,
  Performance, Annual review, l'écart à ta cible, les alertes et Models > Target.
  Montants : bruts ou nets selon le bouton Brut / Net du menu ; nets sur les pages qu'il ne change pas (Performance…).
  Ouvert sur grand écran, sauf si tu l'as replié (préférence usageMenu) ; replié sur petit écran (menu en onglets).
  Ancre #patrimoine-usage : un lien vers elle (Performance, Annual review, Models > Target…) l'ouvre.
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
    <p class="mt-2 max-w-xs text-xs text-ink-3">{{ t('usageWealth.menuLead') }}</p>

    <ul class="mt-3 space-y-3">
      <li v-for="group in table.assets" :key="group.asset" :data-testid="`usage-asset-${group.asset}`">
        <!-- Type d'actif : sa case vaut pour tous ses sous-types -->
        <label class="flex cursor-pointer items-start gap-2 text-sm font-semibold text-ink">
          <input
            type="checkbox"
            class="mt-0.5 h-4 w-4 shrink-0 accent-accent"
            :checked="group.side === 'usage'"
            :indeterminate="group.side === 'mixed'"
            @change="choose(group.subs, $event.target.checked)"
          />
          <span class="min-w-0 flex-1 break-words">{{ group.asset || t('data.unknown') }}</span>
          <span class="shrink-0 tabular-nums">{{ formatAmount(group.amount) }}</span>
        </label>

        <!-- Ses sous-types, en retrait -->
        <ul class="ml-2 mt-1.5 space-y-2 border-l border-line pl-3">
          <li v-for="item in group.subs" :key="`${group.asset}›${item.sub}`" :data-testid="`usage-sub-${group.asset}-${item.sub}`">
            <label class="flex cursor-pointer items-start gap-2 text-sm text-ink">
              <input
                type="checkbox"
                class="mt-0.5 h-4 w-4 shrink-0 accent-accent"
                :checked="item.side === 'usage'"
                :indeterminate="item.side === 'mixed'"
                @change="choose([item], $event.target.checked)"
              />
              <span class="min-w-0 flex-1">
                <span class="block truncate" :title="item.sub || t('usageWealth.noSub')">{{ item.sub || t('usageWealth.noSub') }}</span>
                <span class="block truncate text-xs text-ink-3" :title="contents(item)">{{ contents(item) }}</span>
              </span>
              <span class="mt-0.5 shrink-0 text-xs tabular-nums text-ink-2">{{ formatAmount(item.amount) }}</span>
            </label>
            <p v-if="item.follows || item.byDefault" class="ml-6 mt-0.5 text-xs text-ink-3">{{ followText(item) }}</p>
            <p v-if="item.warn" class="ml-6 mt-0.5 text-xs text-warning">
              {{ t(item.usual === 'financial' ? 'usageWealth.warnFinancial' : 'usageWealth.warnUsage') }}
            </p>
          </li>
        </ul>
      </li>
    </ul>

    <div class="mt-4 border-t border-line pt-3 text-xs text-ink-3">
      <p class="flex items-baseline justify-between gap-2 text-sm font-semibold text-ink">
        <span>{{ t(mode === 'net' ? 'usageWealth.tableAmountNet' : 'usageWealth.tableAmountGross') }}</span>
        <span class="tabular-nums">{{ formatAmount(table.total) }}</span>
      </p>
      <p class="mt-1">{{ t('usageWealth.totalSides', { financial: table.counts.financial, usage: table.counts.usage }) }}</p>
      <p v-if="usageSetting.error.value" role="alert" class="mt-2 text-danger">{{ usageSetting.error.value }}</p>
      <p class="mt-2 max-w-xs">{{ t('usageWealth.tableNote') }}</p>
    </div>
  </details>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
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

// Cocher un type d'actif coche tous ses sous-types ; le choix se garde par paire « type d'actif › sous-type ». Un
// sous-type qui resterait d'usage par une autre règle (même compte qu'un bien, ticker sans cotation), décoché, en est
// détaché (choosePairs)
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
