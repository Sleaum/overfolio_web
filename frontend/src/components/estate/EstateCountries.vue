<!--
  Models > Estate, « Selon le pays » (views/ModelsEstatePage.vue, après les risques) : la même succession taxée en
  France et en Thaïlande, côte à côte (modules de lib/estate/countries/), avec où vit chacun (profil
  estate.countries : toi, ton conjoint, chaque enfant ; France par défaut) et qui taxe quoi (whoTaxes). Pas de
  convention entre la France et la Thaïlande pour les successions : la même succession peut être taxée deux fois, la
  France déduisant l'impôt payé à l'étranger sur les biens situés hors de France. Montants thaïs convertis au dernier
  taux de la BCE. Props : `result` (succession, en euros), `toDisplay` (euros -> devise d'affichage).
-->
<template>
  <section aria-labelledby="titre-pays" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="estate-countries">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-pays" class="text-h3 text-ink">{{ t('estatePage.countries.title') }}</h2>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.countries.lead') }}</p>
    </div>

    <p v-if="!result || !result.heirs" class="px-4 py-4 text-sm text-ink-2 sm:px-6">{{ t('estatePage.risks.none') }}</p>
    <p v-else-if="toThb(1) === null" class="px-4 py-4 text-sm text-ink-2 sm:px-6" data-testid="estate-countries-no-rate">{{ t('estatePage.countries.noRate') }}</p>
    <template v-else>
      <!-- Où vit chacun -->
      <div class="flex flex-wrap gap-x-6 gap-y-3 p-4 sm:p-6">
        <div v-for="person in persons" :key="person.key">
          <label :for="`estate-pays-${person.key}`" class="block text-xs text-ink-2">{{ person.label }}</label>
          <AppSelect :id="`estate-pays-${person.key}`" class="mt-1" size="sm" :model-value="places[person.key] ?? 'FR'" @update:model-value="(value) => setPlace(person.key, value)">
            <option v-for="code in COUNTRY_CODES" :key="code" :value="code">{{ t(`estatePage.countries.names.${code}`) }}</option>
          </AppSelect>
        </div>
      </div>

      <div class="overflow-x-auto border-t border-line">
        <table class="w-full min-w-[44rem] border-collapse text-sm" data-testid="estate-countries-table">
          <caption class="sr-only">{{ t('estatePage.countries.caption') }}</caption>
          <thead>
            <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
              <th scope="col" class="px-4 py-3 sm:px-6">{{ t('estatePage.succession.heir') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.countries.received') }}</th>
              <th v-for="code in COUNTRY_CODES" :key="code" scope="col" class="px-3 py-3 text-right">{{ t('estatePage.countries.taxIn', { country: t(`estatePage.countries.names.${code}`) }) }}</th>
              <th scope="col" class="px-4 py-3 sm:px-6">{{ t('estatePage.countries.who') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.key" class="border-b border-line">
              <th scope="row" class="px-4 py-2.5 text-left font-medium text-ink sm:px-6">{{ row.label }}</th>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(toDisplay(row.received)) }}</td>
              <td v-for="code in COUNTRY_CODES" :key="code" class="px-3 py-2.5 text-right tabular-nums" :class="row.who[code] ? 'text-ink' : 'text-ink-3'">{{ formatAmount(row.taxes[code]) }}</td>
              <td class="px-4 py-2.5 text-ink-2 sm:px-6" :data-testid="`estate-who-${row.key}`">{{ whoText(row.who) }}</td>
            </tr>
            <tr class="font-semibold">
              <th scope="row" class="px-4 py-2.5 text-left text-ink sm:px-6">{{ t('estatePage.countries.total') }}</th>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(toDisplay(result.transmitted)) }}</td>
              <td v-for="code in COUNTRY_CODES" :key="code" class="px-3 py-2.5 text-right tabular-nums text-ink" :data-testid="`estate-country-total-${code}`">{{ formatAmount(totals[code]) }}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>

      <ul class="space-y-1 border-t border-line px-4 py-4 text-sm text-ink-2 sm:px-6" data-testid="estate-countries-notes">
        <li>{{ t('estatePage.countries.notes.france', territory) }}</li>
        <li>{{ t('estatePage.countries.notes.thailand', thaiLaw) }}</li>
        <li v-if="double" class="font-medium text-warning">{{ t('estatePage.countries.notes.double') }}</li>
        <li>{{ t('estatePage.countries.notes.treaty') }}</li>
        <li>{{ t('estatePage.countries.notes.gifts', thaiGift) }}</li>
      </ul>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppSelect from '../ui/AppSelect.vue'
import { COUNTRIES, COUNTRY_CODES, whoTaxes } from '../../lib/estate/countries/index.js'
import { convertLatest, displayCurrency } from '../../lib/displayCurrency.js'
import { rule } from '../../lib/estateRules.js'
import { estateSettings, updateEstate } from '../../lib/estateSettings.js'
import { formatAmount, percent } from '../../lib/format.js'

const props = defineProps({
  result: { type: Object, default: null },
  toDisplay: { type: Function, required: true },
})

const { t } = useI18n()
const today = new Date().toISOString().slice(0, 10)
const options = computed(() => ({ date: today, proposed: Boolean(estateSettings.value.proposed) }))

const places = computed(() => estateSettings.value.countries ?? {})
function setPlace(key, code) {
  const next = { ...places.value }
  if (code === 'FR') delete next[key]
  else next[key] = code
  updateEstate({ countries: Object.keys(next).length ? next : null })
}

/** Nom d'un héritier : ton conjoint, ton partenaire, Enfant 1 (2012)… */
function heirLabel(heir) {
  if (heir.kind !== 'child') return t(`estatePage.heirs.${heir.kind}`)
  const child = estateSettings.value.children?.[heir.index]
  const name = t('estatePage.family.child', { n: heir.index + 1 })
  return child?.birthYear ? `${name} (${child.birthYear})` : name
}
const persons = computed(() => [{ key: 'me', label: t('estatePage.countries.me') }, ...(props.result?.heirs ?? []).map((heir) => ({ key: heir.key, label: heirLabel(heir) }))])

// Conversions : euros -> bahts, montants d'un pays -> devise d'affichage
const toThb = (eur) => convertLatest(eur, 'EUR', 'THB')
const fromCurrency = (amount, currency) => convertLatest(amount, currency, displayCurrency.value) ?? 0

const who = computed(() => whoTaxes(props.result.heirs, places.value))
const byCountry = computed(() =>
  Object.fromEntries(COUNTRIES.map((country) => [country.code, { currency: country.currency, taxes: country.heirTaxes(props.result, toThb, options.value) }])),
)
const rows = computed(() =>
  props.result.heirs.map((heir) => ({
    key: heir.key,
    label: heirLabel(heir),
    received: heir.received + heir.insurance,
    taxes: Object.fromEntries(Object.entries(byCountry.value).map(([code, { currency, taxes }]) => [code, fromCurrency(taxes[heir.key] ?? 0, currency)])),
    who: who.value[heir.key],
  })),
)
const totals = computed(() => Object.fromEntries(COUNTRY_CODES.map((code) => [code, rows.value.reduce((sum, row) => sum + row.taxes[code], 0)])))
// Un héritier taxé par les deux pays, avec de l'impôt des deux côtés
const double = computed(() => rows.value.some((row) => row.who.FR && row.who.TH && row.taxes.FR > 0 && row.taxes.TH > 0))

function whoText(value) {
  if (value.FR && value.TH) return t('estatePage.countries.both')
  if (value.TH) return t('estatePage.countries.names.TH')
  return t('estatePage.countries.names.FR')
}

const territory = computed(() => {
  const heir = rule('fr.territory.heir', options.value)
  return { years: heir.years, outOf: heir.outOf }
})
const thaiLaw = computed(() => {
  const law = rule('th.inheritance', options.value)
  return { threshold: formatAmount(fromCurrency(law.threshold, 'THB')), family: percent(law.family), others: percent(law.others) }
})
const thaiGift = computed(() => {
  const gift = rule('th.gift', options.value)
  return { family: formatAmount(fromCurrency(gift.family, 'THB')), rate: percent(gift.rate) }
})
</script>
