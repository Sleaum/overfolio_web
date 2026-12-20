<!--
  Models > Estate, « Calendrier de donations » (views/ModelsEstatePage.vue, après Par actif) : tes donations déjà
  faites (profil estate.gifts), ce que tu peux donner sans droits aujourd'hui à chaque enfant et petit-enfant
  (availableAt de lib/estateGifts.js), la mesure temporaire pour un logement tant qu'elle est en vigueur, ce que permet
  la nue-propriété, le calendrier jusqu'à tes 90 ans (giftPlan, graphique lib/charts/estate.js, masquable :
  models-estate-gifts) et la comparaison avec une transmission au décès (compareGiving). Props : `totals`
  (assetTotals, en euros), `toDisplay` (euros -> devise d'affichage).
-->
<template>
  <section aria-labelledby="titre-donations" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="estate-gifts">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-donations" class="text-h3 text-ink">{{ t('estatePage.gifts.title') }}</h2>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.gifts.lead', leadValues) }}</p>
    </div>

    <!-- Ton âge et l'horizon -->
    <div class="grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
      <div>
        <label for="estate-naissance" class="block text-sm text-ink-2">{{ t('estatePage.gifts.birthYear') }}</label>
        <input
          id="estate-naissance"
          type="number"
          min="1900"
          :max="thisYear"
          step="1"
          :value="donorBirthYear ?? ''"
          :class="[INPUT, 'mt-1 w-full']"
          aria-describedby="estate-naissance-aide"
          @change="setBirthYear($event.target.value)"
        />
        <p id="estate-naissance-aide" class="mt-1 text-xs text-ink-3">{{ donorAge === null ? t('estatePage.gifts.birthYearHint') : t('estatePage.gifts.age', { age: donorAge }) }}</p>
      </div>
      <div>
        <label for="estate-horizon" class="block text-sm text-ink-2">{{ t('estatePage.gifts.horizon') }}</label>
        <input
          id="estate-horizon"
          type="number"
          min="50"
          max="110"
          step="1"
          :value="settings.horizonAge ?? ''"
          :placeholder="String(DEFAULT_HORIZON)"
          :class="[INPUT, 'mt-1 w-full']"
          aria-describedby="estate-horizon-aide"
          @change="setHorizon($event.target.value)"
        />
        <p id="estate-horizon-aide" class="mt-1 text-xs text-ink-3">{{ t('estatePage.gifts.horizonHint', { age: DEFAULT_HORIZON }) }}</p>
      </div>
    </div>

    <!-- Tes donations déjà faites -->
    <fieldset class="border-t border-line p-4 sm:p-6" data-testid="estate-past-gifts">
      <legend class="sr-only">{{ t('estatePage.gifts.past') }}</legend>
      <p class="text-sm font-semibold text-ink" aria-hidden="true">{{ t('estatePage.gifts.past') }}</p>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.gifts.pastHint') }}</p>
      <p v-if="!people.length" class="mt-2 text-sm text-ink-2">{{ t('estatePage.gifts.noPeople') }}</p>
      <ul v-else-if="gifts.length" class="mt-3 space-y-3">
        <li v-for="(gift, index) in gifts" :key="index" class="flex flex-wrap items-end gap-3" :data-testid="`estate-gift-${index}`">
          <div>
            <label :for="`estate-don-date-${index}`" class="block text-xs text-ink-2">{{ t('estatePage.gifts.date') }}</label>
            <input :id="`estate-don-date-${index}`" type="date" :value="gift.date ?? ''" :max="today" :class="[INPUT, 'mt-1']" @change="setGift(index, { date: $event.target.value || null })" />
          </div>
          <div>
            <label :for="`estate-don-a-${index}`" class="block text-xs text-ink-2">{{ t('estatePage.gifts.to') }}</label>
            <AppSelect :id="`estate-don-a-${index}`" class="mt-1" size="sm" :model-value="gift.to ?? ''" @update:model-value="(value) => setGift(index, { to: value || null })">
              <option value="">–</option>
              <option v-for="person in people" :key="person.key" :value="person.key">{{ person.label }}</option>
            </AppSelect>
          </div>
          <div>
            <label :for="`estate-don-type-${index}`" class="block text-xs text-ink-2">{{ t('estatePage.gifts.kind') }}</label>
            <AppSelect :id="`estate-don-type-${index}`" class="mt-1" size="sm" :model-value="gift.kind ?? 'allowance'" @update:model-value="(value) => setGift(index, { kind: value })">
              <option v-for="kind in GIFT_KINDS" :key="kind" :value="kind">{{ t(`estatePage.gifts.kinds.${kind}`) }}</option>
            </AppSelect>
          </div>
          <div>
            <label :for="`estate-don-montant-${index}`" class="block text-xs text-ink-2">{{ t('estatePage.gifts.amount') }}</label>
            <input
              :id="`estate-don-montant-${index}`"
              type="number"
              min="0"
              step="1000"
              :value="gift.amount ?? ''"
              :class="[INPUT, 'mt-1 w-36']"
              @change="setGift(index, { amount: parseAmount($event.target.value) })"
            />
          </div>
          <AppButton variant="secondary" size="sm" :aria-label="t('estatePage.gifts.removeGift', { n: index + 1 })" @click="removeGift(index)">{{ t('estatePage.family.remove') }}</AppButton>
        </li>
      </ul>
      <AppButton v-if="people.length" class="mt-3" variant="secondary" size="sm" :disabled="gifts.length >= MAX_GIFTS" data-testid="estate-add-gift" @click="addGift">{{ t('estatePage.gifts.addGift') }}</AppButton>
    </fieldset>

    <p v-if="donorBirthYear === null" class="border-t border-line px-4 py-4 text-sm text-ink-2 sm:px-6" data-testid="estate-gifts-need-age">{{ t('estatePage.gifts.needAge') }}</p>
    <p v-else-if="!people.length" class="border-t border-line px-4 py-4 text-sm text-ink-2 sm:px-6">{{ t('estatePage.gifts.needPeople') }}</p>
    <template v-else>
      <!-- Ce que tu peux donner aujourd'hui -->
      <div class="overflow-x-auto border-t border-line">
        <table class="w-full min-w-[42rem] border-collapse text-sm" data-testid="estate-available">
          <caption class="px-4 pt-4 text-left text-sm font-semibold text-ink sm:px-6">{{ t('estatePage.gifts.today') }}</caption>
          <thead>
            <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
              <th scope="col" class="px-4 py-3 sm:px-6">{{ t('estatePage.gifts.person') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.gifts.kinds.allowance') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.gifts.kinds.familyCash') }}</th>
              <th v-if="housing" scope="col" class="px-3 py-3 text-right">{{ t('estatePage.gifts.kinds.housing') }}</th>
              <th scope="col" class="px-4 py-3 sm:px-6">{{ t('estatePage.gifts.next') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in availableRows" :key="row.key" class="border-b border-line last:border-b-0">
              <th scope="row" class="px-4 py-2.5 text-left font-medium text-ink sm:px-6">{{ row.label }}</th>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(toDisplay(row.free.allowance)) }}</td>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(toDisplay(row.free.familyCash)) }}</td>
              <td v-if="housing" class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(toDisplay(row.free.housing)) }}</td>
              <td class="px-4 py-2.5 text-ink-2 sm:px-6">{{ row.next }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Mesure temporaire : logement -->
      <p v-if="housing" class="mx-4 mb-4 mt-2 rounded-lg bg-wash p-4 text-sm text-ink-2 sm:mx-6" data-testid="estate-housing">
        {{ t('estatePage.gifts.housing', { amount: formatAmount(toDisplay(housing.value.amount)), cap: formatAmount(toDisplay(housing.value.perRecipient)), end: formatDateLong(housing.to) }) }}
      </p>

      <!-- Nue-propriété -->
      <p v-if="reach" class="mx-4 mb-4 rounded-lg bg-wash p-4 text-sm text-ink-2 sm:mx-6" data-testid="estate-bare">
        {{ t('estatePage.gifts.bare', { age: donorAge, usufruct: percent(reach.usufruct), allowance: formatAmount(toDisplay(childAllowance)), value: formatAmount(toDisplay(reach.value)) }) }}
      </p>

      <!-- Le calendrier -->
      <div v-if="plan && plan.total > 0 && isChartVisible('models-estate-gifts')" class="border-t border-line p-4 sm:p-6" data-testid="estate-gifts-chart">
        <p class="text-sm font-medium text-ink">{{ t('estatePage.gifts.chartTitle', { age: horizonAge }) }}</p>
        <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.gifts.chartLead', { total: formatAmount(toDisplay(plan.total)) }) }}</p>
        <BaseChart class="mt-2" :option="chartOption" :height="300" :label="t('estatePage.gifts.chartSummary', { total: formatAmount(toDisplay(plan.total)), age: horizonAge })" />
      </div>

      <!-- Donner selon le calendrier ou tout transmettre au décès -->
      <div v-if="comparison" class="border-t border-line p-4 sm:p-6" data-testid="estate-compare">
        <p class="text-sm font-semibold text-ink">{{ t('estatePage.gifts.compareTitle', { age: horizonAge }) }}</p>
        <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.gifts.compareLead') }}</p>
        <div class="mt-4 grid gap-4 md:grid-cols-2">
          <article v-for="side in compareSides" :key="side.key" class="rounded-lg border p-4" :class="side.key === 'planned' ? 'border-accent' : 'border-line'">
            <h3 class="font-semibold text-ink">{{ t(`estatePage.gifts.${side.key}`) }}</h3>
            <dl class="mt-3 space-y-1 text-sm">
              <div v-if="side.given" class="flex justify-between gap-4"><dt class="text-ink-2">{{ t('estatePage.gifts.given') }}</dt><dd class="tabular-nums text-ink">{{ formatAmount(toDisplay(side.given)) }}</dd></div>
              <div class="flex justify-between gap-4"><dt class="text-ink-2">{{ t('estatePage.succession.tax') }}</dt><dd class="tabular-nums text-ink" :data-testid="`estate-compare-${side.key}`">{{ formatAmount(toDisplay(side.tax)) }}</dd></div>
              <div class="flex justify-between gap-4"><dt class="text-ink-2">{{ t('estatePage.gifts.family') }}</dt><dd class="font-semibold tabular-nums text-ink">{{ formatAmount(toDisplay(side.family)) }}</dd></div>
            </dl>
          </article>
        </div>
        <p class="mt-3 text-sm font-medium" :class="comparison.saving > 0 ? 'text-success' : 'text-ink-2'">
          {{ comparison.saving > 0 ? t('estatePage.gifts.saving', { amount: formatAmount(toDisplay(comparison.saving)) }) : t('estatePage.gifts.noSaving') }}
        </p>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../ui/AppButton.vue'
import AppSelect from '../ui/AppSelect.vue'
import BaseChart from '../charts/BaseChart.vue'
import { useTheme } from '../../composables/useTheme.js'
import { RECALL_YEARS } from '../../lib/estate.js'
import { DEFAULT_HORIZON, GIFT_KINDS, MAX_GIFTS, availableAt, bareOwnershipReach, compareGiving, giftBeneficiaries, giftPlan } from '../../lib/estateGifts.js'
import { rule, ruleOf } from '../../lib/estateRules.js'
import { estateSettings, updateEstate } from '../../lib/estateSettings.js'
import { fireSettings, updateFire } from '../../lib/fireSettings.js'
import { estateGiftsOption } from '../../lib/charts/estate.js'
import { formatAmount, formatDateLong, formatMonthYear, percent } from '../../lib/format.js'
import { isChartVisible } from '../../lib/hiddenCharts.js'
import { chartInk } from '../../lib/palette.js'

const props = defineProps({
  totals: { type: Object, required: true },
  toDisplay: { type: Function, required: true },
})

const { t } = useI18n()
const theme = useTheme()

const INPUT = 'rounded-lg border border-line-strong bg-paper px-3 py-2 text-sm tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const today = new Date().toISOString().slice(0, 10)
const thisYear = Number(today.slice(0, 4))
// Règles du jour, ou celles en discussion si tu as choisi de simuler avec (Risques)
const rules = computed(() => ({ date: today, proposed: Boolean(estateSettings.value.proposed) }))

const settings = computed(() => estateSettings.value)
const gifts = computed(() => settings.value.gifts ?? [])
const donorBirthYear = computed(() => fireSettings.value.birthYear ?? null)
const donorAge = computed(() => (donorBirthYear.value === null ? null : thisYear - donorBirthYear.value))
const horizonAge = computed(() => settings.value.horizonAge ?? DEFAULT_HORIZON)

const leadValues = computed(() => ({
  allowance: formatAmount(props.toDisplay(rule('fr.directLine.allowance', rules.value))),
  grandchild: formatAmount(props.toDisplay(rule('fr.grandchild.allowance', rules.value))),
  cash: formatAmount(props.toDisplay(rule('fr.gift.familyCash', rules.value).amount)),
  years: RECALL_YEARS,
}))

/* ---------- Réglages ---------- */

/** Champ vide -> null ; sinon le nombre, arrondi au pas et borné. */
function parseNumber(raw, min, max, step = 1) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  if (text === '' || !Number.isFinite(value)) return null
  return Math.min(max, Math.max(min, Math.round(value / step) * step))
}
const parseAmount = (raw) => parseNumber(raw, 0, 1e10, 1)
// L'année de naissance est celle de FIRE : une seule pour tout le site
const setBirthYear = (raw) => updateFire({ birthYear: parseNumber(raw, 1900, thisYear) })
const setHorizon = (raw) => updateEstate({ horizonAge: parseNumber(raw, 50, 110) })

function setGift(index, patch) {
  const next = gifts.value.map((gift, i) => {
    if (i !== index) return gift
    const merged = { ...gift, ...patch }
    for (const key of Object.keys(merged)) if (merged[key] === null || merged[key] === undefined) delete merged[key]
    return merged
  })
  updateEstate({ gifts: next })
}
const addGift = () => updateEstate({ gifts: [...gifts.value, { kind: 'allowance', date: today }] })
const removeGift = (index) => {
  const next = gifts.value.filter((_, i) => i !== index)
  updateEstate({ gifts: next.length ? next : null })
}

/* ---------- Aujourd'hui ---------- */

const people = computed(() =>
  giftBeneficiaries(settings.value).map((person) => {
    const name = t(person.kind === 'child' ? 'estatePage.family.child' : 'estatePage.family.grandchild', { n: person.index + 1 })
    return { ...person, label: person.birthYear ? `${name} (${person.birthYear})` : name }
  }),
)
const housing = computed(() => ruleOf('fr.gift.housing', rules.value))
const plan = computed(() =>
  giftPlan({
    beneficiaries: people.value,
    gifts: gifts.value,
    donorBirthYear: donorBirthYear.value,
    today,
    horizonAge: horizonAge.value,
    budget: Math.max(0, props.totals.estate - (props.totals.residence ?? 0) - (props.totals.dutreil ?? 0)),
    proposed: rules.value.proposed,
  }),
)
const availableRows = computed(() =>
  people.value.map((person) => {
    const free = availableAt({ beneficiary: person, gifts: gifts.value, donorBirthYear: donorBirthYear.value, date: today, proposed: rules.value.proposed })
    // Prochaine date du calendrier pour lui, après aujourd'hui
    const next = plan.value?.gifts.find((gift) => gift.to === person.key && gift.date > today)
    return { ...person, free, next: next ? t('estatePage.gifts.nextAt', { date: formatMonthYear(next.date), amount: formatAmount(props.toDisplay(next.amount)) }) : '–' }
  }),
)
const childAllowance = computed(() => rule('fr.directLine.allowance', rules.value))
const reach = computed(() => (donorAge.value !== null && settings.value.children?.length ? bareOwnershipReach(childAllowance.value, donorAge.value, rules.value) : null))

/* ---------- Calendrier et comparaison ---------- */

const ink = computed(() => chartInk(theme.isDark.value ? 'dark' : 'light'))
const chartOption = computed(() =>
  estateGiftsOption(
    plan.value.byYear.map((row) => ({ year: row.year, values: Object.fromEntries(Object.entries(row.values).map(([key, value]) => [key, props.toDisplay(value)])) })),
    people.value,
    ink.value,
  ),
)
const comparison = computed(() => compareGiving({ settings: settings.value, totals: props.totals, plan: plan.value }))
const compareSides = computed(() => [
  { key: 'atDeath', tax: comparison.value.atDeath.tax, family: comparison.value.familyAtDeath, given: 0 },
  { key: 'planned', tax: comparison.value.planned.tax, family: comparison.value.familyPlanned, given: comparison.value.given },
])
</script>
