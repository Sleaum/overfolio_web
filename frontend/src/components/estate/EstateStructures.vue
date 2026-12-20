<!--
  Models > Estate, « Montages » (views/ModelsEstatePage.vue, après la comparaison par pays) : trois fiches, SCI avec
  démembrement, société civile de portefeuille (le « family office » d'une famille) et trust, chacune avec ce qu'elle
  apporte, ce qu'elle coûte et ses contraintes. Pour la SCI et la société civile, un calcul (bareGiftSaving de
  lib/estateStructures.js) : le montant placé (par défaut, ton immobilier hors résidence, ou tes placements financiers,
  dans la succession) et son coût annuel, gardés sur ton compte (estate.structures, en euros), l'économie de droits en
  donnant la nue-propriété des parts aujourd'hui, et combien d'années elle paie le montage. Le trust n'a pas de calcul :
  vu de France, il ne fait pas économiser de droits. Props : `lines` (assetLines, devise d'affichage), `params`
  (estateParams, en euros), `share` (0 à 1), `toDisplay` et `toEur` (conversions).
-->
<template>
  <section aria-labelledby="titre-montages" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="estate-structures">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-montages" class="text-h3 text-ink">{{ t('estatePage.structures.title') }}</h2>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.structures.lead') }}</p>
    </div>
    <ul class="grid gap-4 p-4 sm:p-6 xl:grid-cols-3">
      <li v-for="key in STRUCTURES" :key="key" class="flex flex-col rounded-lg border border-line p-4" :data-testid="`estate-structure-${key}`">
        <h3 class="font-semibold text-ink">{{ t(`estatePage.structures.${key}.name`) }}</h3>
        <dl class="mt-3 space-y-2 text-sm">
          <div v-for="part in PARTS" :key="part">
            <dt class="text-xs font-semibold text-ink-3">{{ t(`estatePage.structures.parts.${part}`) }}</dt>
            <dd class="mt-0.5 text-ink-2">{{ t(`estatePage.structures.${key}.${part}`, texts) }}</dd>
          </div>
        </dl>

        <!-- Le calcul : SCI et société civile de portefeuille -->
        <div v-if="COMPUTED.includes(key)" class="mt-4 border-t border-line pt-4">
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label :for="`estate-montant-${key}`" class="block text-xs text-ink-2">{{ t('estatePage.structures.amount') }}</label>
              <input
                :id="`estate-montant-${key}`"
                type="number"
                min="0"
                step="10000"
                :value="settingsOf(key).amount ?? ''"
                :placeholder="String(Math.round(defaults[key]))"
                :class="[INPUT, 'mt-1 w-full']"
                @change="setStructure(key, { amount: parseAmount($event.target.value) })"
              />
            </div>
            <div>
              <label :for="`estate-cout-${key}`" class="block text-xs text-ink-2">{{ t('estatePage.structures.cost') }}</label>
              <input
                :id="`estate-cout-${key}`"
                type="number"
                min="0"
                step="100"
                :value="settingsOf(key).cost ?? ''"
                placeholder="0"
                :class="[INPUT, 'mt-1 w-full']"
                @change="setStructure(key, { cost: parseAmount($event.target.value) })"
              />
            </div>
          </div>
          <p class="mt-1 text-xs text-ink-3">{{ t(`estatePage.structures.amountHint.${key}`) }}</p>
          <p v-if="!results[key]" class="mt-3 text-sm text-ink-2">{{ donorAge === null ? t('estatePage.gifts.needAge') : t('estatePage.structures.needData') }}</p>
          <dl v-else class="mt-3 space-y-1 text-sm" :data-testid="`estate-structure-result-${key}`">
            <div class="flex justify-between gap-4">
              <dt class="text-ink-2">{{ t('estatePage.structures.bare', { usufruct: percent(results[key].usufruct) }) }}</dt>
              <dd class="tabular-nums text-ink">{{ formatAmount(toDisplay(results[key].bare)) }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt class="text-ink-2">{{ t('estatePage.structures.giftTax') }}</dt>
              <dd class="tabular-nums text-ink">{{ formatAmount(toDisplay(results[key].giftTax)) }}</dd>
            </div>
            <div class="flex justify-between gap-4">
              <dt class="text-ink-2">{{ t('estatePage.structures.saving') }}</dt>
              <dd class="font-semibold tabular-nums" :class="results[key].saving > 0 ? 'text-success' : 'text-ink'">{{ formatAmount(toDisplay(results[key].saving)) }}</dd>
            </div>
            <p class="pt-1 text-sm text-ink" :data-testid="`estate-structure-years-${key}`">{{ verdict(key) }}</p>
          </dl>
        </div>
      </li>
    </ul>
    <p class="border-t border-line px-4 py-3 text-xs text-ink-3 sm:px-6">{{ t('estatePage.structures.note') }}</p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { rule } from '../../lib/estateRules.js'
import { estateSettings, updateEstate } from '../../lib/estateSettings.js'
import { COMPUTED, STRUCTURES, bareGiftSaving, paidYears } from '../../lib/estateStructures.js'
import { fireSettings } from '../../lib/fireSettings.js'
import { formatAmount, formatDecimal, percent } from '../../lib/format.js'
import { classOfRow } from '../../lib/target.js'

const props = defineProps({
  lines: { type: Array, required: true },
  params: { type: Object, required: true },
  share: { type: Number, default: 1 },
  toDisplay: { type: Function, required: true },
  toEur: { type: Function, required: true },
})

const { t } = useI18n()

const INPUT = 'rounded-lg border border-line-strong bg-paper px-3 py-2 text-sm tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const PARTS = ['brings', 'costs', 'limits']
const today = new Date().toISOString().slice(0, 10)
const donorAge = computed(() => (fireSettings.value.birthYear ? Number(today.slice(0, 4)) - fireSettings.value.birthYear : null))

// Textes des fiches : la règle du trust
const texts = computed(() => {
  const trust = rule('fr.trust', { date: today })
  return { rate: percent(trust.unidentified) }
})

const settingsOf = (key) => estateSettings.value.structures?.[key] ?? {}
/** Champ vide -> null ; sinon un montant en euros, positif. */
function parseAmount(raw) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  if (text === '' || !Number.isFinite(value)) return null
  return Math.min(1e11, Math.max(0, Math.round(value)))
}
function setStructure(key, patch) {
  const all = { ...(estateSettings.value.structures ?? {}) }
  const merged = { ...(all[key] ?? {}), ...patch }
  for (const name of Object.keys(merged)) if (merged[name] === null || merged[name] === undefined) delete merged[name]
  if (Object.keys(merged).length) all[key] = merged
  else delete all[key]
  updateEstate({ structures: Object.keys(all).length ? all : null })
}

// Montant placé par défaut (en euros) : ton immobilier hors résidence (SCI), tes placements financiers (société civile)
const defaults = computed(() => {
  const sum = (test) => props.lines.filter((line) => line.regime === 'estate' && test(classOfRow(line.asset))).reduce((total, line) => total + (props.toEur(line.value) ?? 0) * props.share, 0)
  return {
    sci: Math.max(0, sum((kind) => kind === 'realEstate')),
    holding: Math.max(0, sum((kind) => ['equity', 'bondsMid', 'cash', 'gold', 'commodities', 'trend'].includes(kind))),
  }
})

const results = computed(() =>
  Object.fromEntries(COMPUTED.map((key) => [key, bareGiftSaving(props.params, { amount: settingsOf(key).amount ?? defaults.value[key], donorAge: donorAge.value })])),
)

/** « L'économie paie le montage pendant 12 ans », ou ce qui manque. */
function verdict(key) {
  const result = results.value[key]
  const cost = settingsOf(key).cost ?? 0
  if (result.saving <= 0) return t('estatePage.structures.noSaving')
  if (!(cost > 0)) return t('estatePage.structures.noCost')
  return t('estatePage.structures.years', { cost: formatAmount(props.toDisplay(cost)), years: formatDecimal(paidYears(result.saving, cost)) })
}
</script>
