<!--
  Page « Taxes » (/charts/taxes), onglet de Performance après Annual review : l'impôt français estimé d'une année de
  revenus (calculs : lib/taxes/, tables et cours : composables/useTaxes.js). Toujours en euros.
  1. Impôt estimé (KeyFigures) : total, revenus, placements au plus bas et au plus haut, reste à payer ; puis flat tax ou
     barème, le moins cher des deux.
  2. Ce que tu saisis (components/taxes/TaxForm.vue), avec les cases de la déclaration.
  3. Ventes repérées dans history (TaxSales.vue) ; 4. dividendes et intérêts de income ; 5. où va chaque résultat sur la
  déclaration ; 6. si tu vendais aujourd'hui (TaxLatent.vue) ; 7. ce que l'estimation ne compte pas.
  L'année est dans l'adresse (?year=2026).
-->
<template>
  <div>
    <PageTabs page="taxes" />
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.taxes') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('taxes.lead') }}</p>
    </header>

    <PageState :status="status" :error="error" :missing-table="missingTable" :problem="model?.problem" :empty="model?.empty" :reload="reload" table="history" kind="page" :loading-text="t('taxes.loading')">
      <p v-if="!years.length" class="mt-8 rounded-xl border border-line bg-paper p-6 text-ink-2">{{ t('taxes.notEnough') }}</p>
      <template v-else>
        <div class="mt-8 w-40">
          <label for="annee-impot" class="block text-sm font-medium text-ink">{{ t('taxes.year') }}</label>
          <AppSelect id="annee-impot" v-model="year" size="lg" display="block" class="mt-1.5" data-testid="tax-year">
            <option v-for="option in years" :key="option" :value="option">{{ option }}</option>
          </AppSelect>
        </div>

        <p v-if="!estimate" class="mt-8 rounded-xl border border-line bg-paper p-6 text-ink-2" data-testid="tax-no-rules">{{ t('taxes.noRules', { year }) }}</p>
        <template v-else>
          <KeyFigures class="mt-8" :title="t('taxes.figures.title', { year })" :lead="t('taxes.figures.lead')" :items="figures" title-id="titre-impot" testid="tax-figures">
            <div class="space-y-2 border-t border-line px-4 py-4 text-sm text-ink-2 sm:px-6">
              <p v-if="loadingPrices" role="status">{{ t('taxes.sales.loading') }}</p>
              <p v-if="advice" data-testid="tax-advice"><span class="font-semibold text-ink">{{ t('taxes.advice.title') }}</span> {{ advice }}</p>
              <p v-if="sums.unknown" class="text-ink" data-testid="tax-unknown">{{ t('taxes.unknown', { count: sums.unknown }, sums.unknown) }}</p>
              <p v-if="rulesOf(year).provisional">{{ t('taxes.provisional', { year, next: Number(year) + 1 }) }}</p>
              <p class="font-semibold text-ink">{{ t('taxes.notForFiling') }}</p>
            </div>
          </KeyFigures>

          <TaxForm class="mt-10" :year="year" :recent="recent" />
        </template>

        <TaxSales class="mt-10" :sales="sums.sales" :year="year" :loading="loadingPrices" :unmeasured="unmeasured" />

        <section v-if="estimate" aria-labelledby="titre-impot-cases" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="tax-codes">
          <div class="border-b border-line px-4 py-4 sm:px-6">
            <h2 id="titre-impot-cases" class="text-h3 text-ink">{{ t('taxes.codes.title') }}</h2>
            <p class="mt-1 text-sm text-ink-2">{{ t('taxes.codes.lead') }}</p>
          </div>
          <dl class="divide-y divide-line">
            <div v-for="line in codeLines" :key="line.key" class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-2.5 sm:px-6">
              <dt class="flex flex-wrap items-center gap-2 text-ink-2">{{ t(`taxes.codes.${line.key}`) }} <TaxCode :code="line.code" /></dt>
              <dd class="font-semibold tabular-nums text-ink">{{ line.value }}</dd>
            </div>
          </dl>
          <p class="border-t border-line px-4 py-3 text-sm text-ink-3 sm:px-6">
            {{ t('taxes.codes.income') }}<template v-if="received.sheltered > 0">{{ ' ' + t('taxes.codes.sheltered', { amount: euros(received.sheltered) }) }}</template>
          </p>
        </section>

        <TaxLatent class="mt-10" :items="latent" />

        <section aria-labelledby="titre-impot-limites" class="mt-10 max-w-3xl text-sm text-ink-2">
          <h2 id="titre-impot-limites" class="font-semibold text-ink">{{ t('taxes.limits.title') }}</h2>
          <p class="mt-2">{{ t('taxes.limits.text') }}</p>
          <p class="mt-2">
            {{ t('taxes.limits.official') }}
            <a href="https://www.impots.gouv.fr/simulateurs" target="_blank" rel="noopener noreferrer" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">impots.gouv.fr</a>
          </p>
        </section>
      </template>
    </PageState>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import KeyFigures from '../components/KeyFigures.vue'
import PageState from '../components/PageState.vue'
import PageTabs from '../components/PageTabs.vue'
import TaxCode from '../components/taxes/TaxCode.vue'
import TaxForm from '../components/taxes/TaxForm.vue'
import TaxLatent from '../components/taxes/TaxLatent.vue'
import TaxSales from '../components/taxes/TaxSales.vue'
import AppSelect from '../components/ui/AppSelect.vue'
import { useTaxes } from '../composables/useTaxes.js'
import { percent } from '../lib/format.js'
import { RESULT_CODES, taxSettings } from '../lib/taxSettings.js'
import { latentTax } from '../lib/taxes/estimate.js'
import { latestRules, rulesOf } from '../lib/taxes/rules.js'
import { euroRange, euros } from '../lib/taxes/text.js'
import { usageSubtypes, usageTest } from '../lib/usageWealth.js'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { status, error, missingTable, model, tables, reload, years, sumsOf, receivedOf, estimateOf, unmeasured, loadingPrices } = useTaxes()

const today = new Date().toISOString().slice(0, 10)
// Année de l'adresse, sinon la plus récente que le site sait calculer
const year = computed({
  get: () => (years.value.includes(String(route.query.year ?? '')) ? String(route.query.year) : (years.value.find((item) => rulesOf(item)) ?? years.value[0] ?? '')),
  set: (value) => router.replace({ query: { ...route.query, year: value } }),
})
// La déclaration des revenus d'une année ouvre en avril de l'année suivante
const recent = computed(() => today < `${Number(year.value) + 1}-04-01`)

const sums = computed(() => sumsOf(year.value))
const received = computed(() => receivedOf(year.value))
const estimate = computed(() => (status.value === 'ready' ? estimateOf(year.value) : null))

const figures = computed(() => {
  const e = estimate.value
  if (!e) return []
  const items = [
    { key: 'total', label: t('taxes.figures.total'), value: e.income ? euroRange(e.total) : '–', hint: e.income ? t('taxes.figures.totalHint') : t('taxes.figures.missing') },
    {
      key: 'income',
      label: t('taxes.figures.income'),
      value: e.income ? euros(e.income.tax) : '–',
      hint: e.income ? t('taxes.figures.incomeHint', { amount: euros(e.income.taxable), rate: percent(e.income.bracket) }) : '',
    },
    { key: 'placements', label: t('taxes.figures.placements'), value: euroRange(e.placements), hint: t('taxes.figures.placementsHint') },
  ]
  if (e.income && e.remaining) {
    const refund = e.remaining.high < 0
    items.push({
      key: 'remaining',
      label: t(refund ? 'taxes.figures.refund' : 'taxes.figures.remaining'),
      value: refund ? euroRange({ low: -e.remaining.high, high: -e.remaining.low }) : euroRange(e.remaining),
      hint: t('taxes.figures.remainingHint'),
    })
  }
  return items
})

// Flat tax ou barème : le moins cher des deux, et les cases à cocher
const advice = computed(() => {
  const e = estimate.value
  if (!e?.best) return ''
  if (e.best === 'flat') return t('taxes.advice.flat')
  const boxes = [e.scale.choice.capital && '2OP', e.scale.choice.crypto && '3CN'].filter(Boolean).join(', ')
  if (e.best === 'depends' || !e.scale.same || !boxes) return t('taxes.advice.depends')
  return t('taxes.advice.scale', { range: euroRange(e.scale), boxes })
})

// Où va chaque résultat ; seulement les cases qui ont un montant ou un choix à faire
const codeLines = computed(() => {
  const { securities, crypto } = sums.value
  const gain = ({ low, high }) => (high > 0.5 ? euroRange({ low: Math.max(0, low), high }) : '')
  const loss = ({ low, high }) => (low < -0.5 ? euroRange({ low: Math.max(0, -high), high: -low }) : '')
  const best = estimate.value?.best
  const tick = (on) => (on ? t('taxes.codes.tick') : t('taxes.codes.leave'))
  const values = {
    dividends: received.value.dividends > 0 ? euros(received.value.dividends) : '',
    interest: received.value.interest > 0 ? euros(received.value.interest) : '',
    securitiesGain: gain(securities),
    securitiesLoss: loss(securities),
    cryptoGain: estimate.value?.gains.crypto.high > 0.5 ? euroRange(estimate.value.gains.crypto) : '',
    cryptoLoss: loss(crypto),
    scaleCapital: best === 'scale' || best === 'flat' ? tick(best === 'scale' && estimate.value.scale.same && estimate.value.scale.choice.capital) : '',
    scaleCrypto: (best === 'scale' || best === 'flat') && estimate.value.gains.crypto.high > 0.5 ? tick(best === 'scale' && estimate.value.scale.same && estimate.value.scale.choice.crypto) : '',
  }
  return RESULT_CODES.map(([key, code]) => ({ key, code, value: values[key] || t('taxes.codes.nothing') }))
})

const latent = computed(() => {
  const portfolio = tables.portfolio.data.value
  if (!portfolio || status.value !== 'ready') return []
  return latentTax({
    portfolio,
    envelopes: tables.envelopes.data.value,
    rules: latestRules(),
    couple: taxSettings.value.years[year.value]?.situation === 'couple',
    today,
    isUsage: usageTest(portfolio, usageSubtypes.value, portfolio),
  })
})
</script>
