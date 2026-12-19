<!--
  Snapshot, dans le bloc « Ton patrimoine » (ancre #patrimoine-usage) : le patrimoine financier et le patrimoine
  d'usage (résidence, voiture…), chacun avec son anneau par type d'actif (lib/usageRings.js), brut ou net selon le
  bouton ; puis le choix, toujours visible, dans un tableau : chaque type d'actif, et dessous, en retrait, ses
  sous-types (lib/usageTable.js), chacun avec son montant et ses boutons Financier / Usage (UsageChoice.vue) ; choisir un
  type d'actif choisit tous ses sous-types. Le choix est gardé sur le profil (usage_subtypes, par paire « type d'actif ›
  sous-type ») et sert aussi à l'écart à ta cible, aux alertes, à Models > Target et à Annual review. Les montants et la barre sont en tête du bloc (UsageSummary.vue).
-->
<template>
  <section
    v-if="data"
    id="patrimoine-usage"
    aria-labelledby="titre-patrimoine-usage"
    class="scroll-mt-24 border-t border-line px-4 py-5 sm:px-6"
    data-testid="usage-split"
  >
    <h3 id="titre-patrimoine-usage" class="text-base font-semibold text-ink">{{ t('usageWealth.title') }}</h3>
    <p class="mt-1 max-w-3xl text-sm text-ink-2">{{ t('usageWealth.lead') }}</p>

    <!-- Un anneau pour chacun, par type d'actif (les couleurs de l'anneau du bloc) -->
    <div v-if="props.rings" class="mt-5 grid gap-8 md:grid-cols-2">
      <div v-for="ring in ringList" :key="ring.key" class="min-w-0" :data-testid="`usage-ring-${ring.key}`">
        <h4 class="flex items-center gap-2 font-semibold text-ink">
          <span class="h-2.5 w-2.5 shrink-0 rounded-sm" :class="ring.swatch" aria-hidden="true"></span>
          {{ ring.title }}
        </h4>
        <AssetRing
          v-if="ring.ring"
          class="mt-2"
          :parts="ring.ring.parts"
          :total="ring.ring.total"
          :caption="ring.title"
          :details="ring.ring.details"
          :height="260"
          :list-label="ring.title"
          stacked
        />
        <p v-else class="mt-2 rounded-lg bg-wash px-4 py-6 text-center text-sm text-ink-2">{{ ring.empty }}</p>
      </div>
    </div>

    <!-- Ce qui compte comme usage : type d'actif par type d'actif, puis ses sous-types en retrait (lib/usageTable.js) -->
    <div class="mt-6 overflow-hidden rounded-lg border border-line" data-testid="usage-table">
      <div class="border-b border-line bg-wash px-4 py-3">
        <h4 class="font-semibold text-ink">{{ t('usageWealth.chooseTitle') }}</h4>
        <p class="mt-1 text-sm text-ink-2">{{ t('usageWealth.chooseLead') }}</p>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full border-collapse text-sm">
          <caption class="sr-only">{{ t('usageWealth.chooseTitle') }}</caption>
          <thead>
            <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
              <th scope="col" class="px-4 py-2.5">{{ t('usageWealth.tableType') }}</th>
              <th scope="col" class="hidden px-3 py-2.5 md:table-cell">{{ t('usageWealth.tableContains') }}</th>
              <th scope="col" class="whitespace-nowrap px-3 py-2.5 text-right">{{ t(mode === 'net' ? 'usageWealth.tableAmountNet' : 'usageWealth.tableAmountGross') }}</th>
              <th scope="col" class="hidden px-4 py-2.5 text-right md:table-cell">{{ t('usageWealth.tableSide') }}</th>
            </tr>
          </thead>
          <tbody v-for="group in table.assets" :key="group.asset">
            <!-- Type d'actif : son choix vaut pour tous ses sous-types -->
            <tr class="border-b border-line bg-wash/60" :data-testid="`usage-asset-${group.asset}`">
              <th scope="row" class="px-4 py-2.5 text-left font-semibold text-ink">
                {{ group.asset || t('data.unknown') }}
                <!-- Sur téléphone, le choix passe sous le nom -->
                <UsageChoice class="mt-2 md:hidden" :side="group.side" :label="t('usageWealth.choiceLabel', { name: group.asset || t('data.unknown') })" @choose="(side) => choose(group.subs, side)" />
              </th>
              <td class="hidden px-3 py-2.5 text-ink-3 md:table-cell">{{ t('usageWealth.subCount', { count: group.subs.length }, group.subs.length) }}</td>
              <td class="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-ink">{{ formatAmount(group.amount) }}</td>
              <td class="hidden px-4 py-2 text-right md:table-cell">
                <UsageChoice :side="group.side" :label="t('usageWealth.choiceLabel', { name: group.asset || t('data.unknown') })" @choose="(side) => choose(group.subs, side)" />
              </td>
            </tr>
            <!-- Ses sous-types, en retrait -->
            <tr v-for="item in group.subs" :key="`${group.asset}›${item.sub}`" class="border-b border-line" :data-testid="`usage-sub-${group.asset}-${item.sub}`">
              <th scope="row" class="py-2.5 pl-9 pr-4 text-left align-top font-medium text-ink">
                {{ item.sub || t('usageWealth.noSub') }}
                <!-- Sur téléphone, ce qu'il contient et le choix passent sous son nom -->
                <span class="mt-0.5 block text-xs font-normal text-ink-3 md:hidden">{{ contents(item) }}</span>
                <span v-if="item.follows" class="mt-0.5 block text-xs font-normal text-ink-3 md:hidden">{{ followText(item) }}</span>
                <UsageChoice class="mt-2 md:hidden" :side="item.side" :label="t('usageWealth.choiceLabel', { name: item.sub || t('usageWealth.noSub') })" @choose="(side) => choose([item], side)" />
                <span v-if="item.warn" class="mt-1 block text-xs font-normal text-warning md:hidden">{{ t(item.usual === 'financial' ? 'usageWealth.warnFinancial' : 'usageWealth.warnUsage') }}</span>
              </th>
              <td class="hidden px-3 py-2.5 align-top text-ink-2 md:table-cell">
                {{ contents(item) }}
                <span v-if="item.follows" class="mt-0.5 block text-xs text-ink-3">{{ followText(item) }}</span>
              </td>
              <td class="whitespace-nowrap px-3 py-2.5 text-right align-top tabular-nums text-ink">{{ formatAmount(item.amount) }}</td>
              <td class="hidden px-4 py-2 text-right align-top md:table-cell">
                <UsageChoice :side="item.side" :label="t('usageWealth.choiceLabel', { name: item.sub || t('usageWealth.noSub') })" @choose="(side) => choose([item], side)" />
                <span v-if="item.warn" class="mt-1 block text-xs text-warning">{{ t(item.usual === 'financial' ? 'usageWealth.warnFinancial' : 'usageWealth.warnUsage') }}</span>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr class="text-ink">
              <th scope="row" class="px-4 py-3 text-left font-semibold">{{ t('usageWealth.total') }}</th>
              <td class="hidden px-3 py-3 text-ink-3 md:table-cell">{{ t('usageWealth.subCount', { count: subCount }, subCount) }}</td>
              <td class="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums">{{ formatAmount(table.total) }}</td>
              <td class="hidden px-4 py-3 text-right text-xs text-ink-3 md:table-cell">
                {{ t('usageWealth.totalSides', { financial: table.counts.financial, usage: table.counts.usage }) }}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p v-if="usageSetting.error.value" role="alert" class="border-t border-line px-4 py-2 text-sm text-danger">{{ usageSetting.error.value }}</p>
      <p class="border-t border-line px-4 py-3 text-xs text-ink-3">{{ t('usageWealth.tableNote') }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AssetRing from './AssetRing.vue'
import UsageChoice from './UsageChoice.vue'
import { formatAmount } from '../lib/format.js'
import { usageRings } from '../lib/usageRings.js'
import { usageTable } from '../lib/usageTable.js'
import { setUsagePairs, usagePairsOf, usageSetting, usageSubtypes } from '../lib/usageWealth.js'

const { t } = useI18n()

const props = defineProps({
  portfolio: { type: Object, required: true }, // table portfolio, déjà lue par la page
  mode: { type: String, default: 'net' }, // 'gross' ou 'net' (bouton Brut / Net)
  // Anneaux affichés (vue Graphique du bloc) ; en vue Tableau, seul le tableau du choix reste
  rings: { type: Boolean, default: true },
})

// Sans colonne Sub Asset, rien à séparer : pas d'encart
const table = computed(() => usageTable(props.portfolio, usageSubtypes.value, props.mode))
const data = computed(() => (table.value?.assets.length ? usageRings(props.portfolio, usageSubtypes.value, props.mode) : null))
const subCount = computed(() => table.value.counts.financial + table.value.counts.usage)

const ringList = computed(() => [
  { key: 'financial', title: t('usageWealth.financial'), swatch: 'bg-accent', ring: data.value?.rings.financial, empty: t('usageWealth.financialEmpty') },
  { key: 'usage', title: t('usageWealth.usage'), swatch: 'bg-ink-3', ring: data.value?.rings.usage, empty: t('usageWealth.noneChosen') },
])

// « 3 lignes · House, Car… »
const contents = (item) =>
  `${t('usageWealth.lines', { count: item.count }, item.count)}${item.examples.length ? ` · ${item.examples.join(', ')}${item.more ? '…' : ''}` : ''}`
// « Suit property : même compte (rp). » ; « En partie : … » quand une partie seulement de ses lignes le suit
const followText = (item) => {
  const { sub, envelope, part } = item.follows
  const text = t(envelope ? 'usageWealth.follows' : 'usageWealth.followsLine', { sub, envelope })
  return part ? t('usageWealth.followsPart', { text }) : text
}

// Choisir un type d'actif choisit tous ses sous-types ; le choix se garde par paire « type d'actif › sous-type ». Un
// sous-type qui suit un bien d'usage, mis en financier, s'en détache (setUsagePairs, `follows`), sauf si son bien
// change avec lui (un type d'actif choisi en entier)
const keyOf = (asset, sub) => `${asset}›${sub}`.toLowerCase()
const choose = (items, side) => {
  const chosen = new Set(items.map((item) => keyOf(item.asset, item.sub)))
  const pairs = items.map((item) => ({
    asset: item.asset,
    sub: item.sub,
    follows: Boolean(item.follows) && !chosen.has(keyOf(item.follows.asset, item.follows.sub)),
  }))
  usageSetting.set(setUsagePairs(usageSubtypes.value, usagePairsOf(props.portfolio), pairs, side === 'usage'))
}
</script>
