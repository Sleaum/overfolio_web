<!--
  Page « Portfolio Flow » (/charts/flow) : l'historique du patrimoine mois par mois. En tête, les chiffres clés de la
  période (components/FlowSummary.vue), puis les graphiques de lib/charts (FLOW_CHARTS), « Patrimoine et tendance »
  d'abord. Réglages de toute la page, sous le titre :
  - devises de « Patrimoine par devise » (la devise d'affichage de l'en-tête en est la principale) ; ce graphique est
    en bas de page, et seulement avec deux devises ou plus ;
  - année (?annee=2026) : ne garde que les relevés et les mouvements de cette année-là, comme les pages 2024, 2025 et
    2026 de l'ancien rapport Data Studio ;
  - mois de début et de fin (?de=2026-03&a=2026-09), dans l'année choisie ou sur toute la période, sauf pour
    « Patrimoine et tendance ».
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.flow') }}{{ year ? ` ${year}` : '' }}</h1>
      <p class="mt-3 text-lead text-ink-2">
        {{ t('flowPage.lead') }}
      </p>
    </header>

    <!-- Réglages de toute la page : devises, puis période (année et mois) -->
    <section
      v-if="currencies || years.length > 1 || months.length > 1"
      class="mt-8 space-y-4 rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6"
      :aria-label="t('flowPage.settings')"
      data-testid="flow-settings"
    >
      <CurrencyPicker
        v-if="currencies"
        :available="currencies.available"
        :selected="currencies.selected"
        :more="currencies.more"
        @changed="reloadHistory"
      />
      <!-- Une seule devise : « Patrimoine par devise » n'est pas affiché (il répéterait « Patrimoine et tendance ») -->
      <p v-if="currencies && singleCurrency()" class="text-sm text-ink-3" data-testid="flow-single-currency">
        {{ t('flowPage.singleCurrency') }}
      </p>
      <div v-if="years.length > 1 || months.length > 1" :class="{ 'border-t border-line pt-4': currencies }">
        <PeriodPicker id="annee" :years="years" :year="year" :months="months" :range="range" @year="setYear" @months="setMonths" />
      </div>
    </section>
    <p v-if="periodNote" class="mt-4 max-w-3xl text-sm text-ink-2" aria-live="polite">
      {{ periodNote }}
    </p>
    <!-- Chiffres clés de la période choisie, en net comme Performance (lib/flowSummary.js) -->
    <FlowSummary class="mt-10" :history="history" :inout="inout" :period="summaryPeriod" />
    <ChartGroup ref="group" class="mt-10" :charts="FLOW_CHARTS" :transform="year || range.limited ? onlyPeriod : null">
      <!-- Sous « Tes crédits » : taux, mensualité, date de fin et intérêts restants de chaque prêt (portfolio) -->
      <template #after-debts-by-asset><CreditDetails /></template>
    </ChartGroup>

    <i18n-t keypath="flowPage.footer" tag="p" scope="global" class="mt-12 max-w-2xl border-t border-line pt-6 text-ink-2">
      <template #sheet>
        <router-link to="/googlesheet" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">GoogleSheet</router-link>
      </template>
      <template #snapshot>
        <router-link to="/charts/snapshot" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ t('pages.snapshot') }}</router-link>
      </template>
    </i18n-t>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'
import ChartGroup from '../components/charts/ChartGroup.vue'
import FlowSummary from '../components/FlowSummary.vue'
import CreditDetails from '../components/CreditDetails.vue'
import CurrencyPicker from '../components/charts/CurrencyPicker.vue'
import PeriodPicker from '../components/PeriodPicker.vue'
import { usePeriod } from '../composables/usePeriod.js'
import { availableCurrencies, selectedCurrencies } from '../lib/currencies.js'
import { filterByMonths, filterByYear, monthsOf, yearsOf } from '../lib/charts/flowData.js'
import { FLOW_CHARTS } from '../lib/charts/index.js'
import { singleCurrency } from '../lib/charts/flowCurrency.js'
import { formatMonthKey } from '../lib/format.js'

const { t } = useI18n()
const group = ref(null)

// La table history est déjà chargée par les graphiques (mois prochain compris) : années, mois et devises en viennent
const history = computed(() => group.value?.tableOf('history')?.data?.value)
const years = computed(() => yearsOf(history.value))
// inout, lue par « Entrées, sorties et impôts » : versements des chiffres clés
const inout = computed(() => group.value?.tableOf('inout')?.data?.value ?? null)
const { year, months, range, setYear, setMonths } = usePeriod({
  years: () => years.value,
  monthsOf: (chosen) => monthsOf(history.value, chosen),
})

// « Patrimoine et tendance » (allMonths) garde toute l'année choisie : une tendance sur quelques mois ne dirait rien
const onlyPeriod = (table, spec) => {
  const byYear = filterByYear(table, year.value)
  return spec.allMonths || !range.value.limited ? byYear : filterByMonths(byYear, range.value.from, range.value.to)
}

// Période des chiffres clés : les mois choisis, sinon l'année, sinon tout
const summaryPeriod = computed(() =>
  range.value.limited ? { from: range.value.from, to: range.value.to } : year.value ? { year: year.value } : {},
)

const periodNote = computed(() => {
  if (range.value.limited) {
    const params = { from: formatMonthKey(range.value.from), to: formatMonthKey(range.value.to), year: year.value }
    return t(year.value ? 'flowPage.monthsNoteYear' : 'flowPage.monthsNote', params)
  }
  return year.value ? t('flowPage.yearNote', { year: year.value }) : ''
})

// Devises de « Patrimoine par devise », choisies pour toute la page ; la devise d'affichage de l'en-tête est la
// principale, celle des autres graphiques
const currencies = computed(() => {
  if (!history.value) return null
  const { shown, more } = availableCurrencies(history.value)
  if (!shown.length) return null
  return { available: shown.map((item) => item.code), selected: selectedCurrencies(shown), more }
})

// Une devise ajoutée arrive en colonne : recharger toutes les versions de history
const reloadHistory = () =>
  Object.entries(group.value?.tables ?? {})
    .filter(([key]) => key.split('+')[0] === 'history')
    .forEach(([, table]) => table.reload())
</script>
