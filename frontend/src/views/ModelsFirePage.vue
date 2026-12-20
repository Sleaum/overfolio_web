<!--
  Page « FIRE » de la rubrique Models (/models/fire, menu à gauche : ModelsLayout.vue) : ton indépendance financière.
  Sous le nombre FIRE : ce que tes revenus couvrent déjà (components/fire/FireIncome.vue, onglet income).
  Calculs : lib/fire.js ; réglages gardés sur le profil (lib/fireSettings.js), rendement et épargne mensuelle partagés
  avec ton objectif (lib/goal.js : Target, Simulation). Toujours en net, sur le seul patrimoine financier
  (lib/usageWealth.js : ta résidence et ta voiture ne te versent rien), en monnaie d'aujourd'hui.
  1. Tes hypothèses : dépenses annuelles (vide : celles de l'onglet budget), taux de retrait, épargne mensuelle,
     rendement, inflation, année de naissance, âge de la retraite, revenu d'un temps partiel.
  2. Ton nombre FIRE : dépenses / taux de retrait, ta progression, les paliers Lean, FIRE et Fat avec leur date.
  3. Ta date d'indépendance : la phrase, deux leviers (épargner plus, dépenser moins), la trajectoire (lib/charts/fire.js),
     et, avec les revenus de l'onglet budget, les années selon ton taux d'épargne.
  4. Coast FIRE et Barista FIRE.
  5. Le pont jusqu'à la retraite (components/fire/FireBridge.vue), avec la pension estimée.
  6. Ta retraite selon l'âge de départ (components/fire/FirePensionAges.vue) : estimations d'info-retraite.fr, cumul
     touché et placé, âge où un départ tardif rattrape le plus jeune.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.modelsFire') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('firePage.lead') }}</p>
      <p class="mt-2 text-sm text-ink-3">{{ t('firePage.disclaimer') }}</p>
    </header>

    <!-- 1. Tes hypothèses -->
    <section aria-labelledby="titre-hypotheses" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="fire-settings">
      <div class="border-b border-line px-4 py-4 sm:px-6">
        <h2 id="titre-hypotheses" class="text-h3 text-ink">{{ t('firePage.settings.title') }}</h2>
        <p class="mt-1 text-sm text-ink-3">{{ t('firePage.settings.lead') }}</p>
      </div>
      <div class="grid gap-x-6 gap-y-5 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-4">
        <div v-for="field in fields" :key="field.id">
          <label :for="field.id" class="block text-sm text-ink-2">{{ field.label }}</label>
          <div class="relative mt-1">
            <input
              :id="field.id"
              type="number"
              :min="field.min"
              :max="field.max"
              :step="field.step"
              :value="field.value ?? ''"
              :placeholder="field.placeholder"
              :class="[INPUT, field.unit ? 'pr-24' : '']"
              :aria-describedby="`${field.id}-aide`"
              @change="field.set($event.target.value)"
            />
            <span v-if="field.unit" class="pointer-events-none absolute right-9 top-1/2 -translate-y-1/2 text-sm text-ink-3" aria-hidden="true">{{ field.unit }}</span>
          </div>
          <p :id="`${field.id}-aide`" class="mt-1 text-xs text-ink-3">{{ field.hint }}</p>
        </div>
      </div>
      <p v-if="fireError" class="px-4 pb-4 text-sm text-danger sm:px-6">{{ t('firePage.saveError', { message: fireError }) }}</p>
    </section>

    <div v-if="loading" role="status" class="mt-10 h-48 rounded-xl bg-wash motion-safe:animate-pulse">
      <span class="sr-only">{{ t('modelsPage.compare.loading') }}</span>
    </div>
    <p v-else-if="financial === null" class="mt-10 rounded-xl border border-line bg-paper p-6 text-ink-2">{{ t('targetPage.compare.noData') }}</p>
    <p v-else-if="!plan" class="mt-10 rounded-xl border border-line bg-paper p-6 text-ink-2" data-testid="fire-no-expenses">{{ t('firePage.noExpenses') }}</p>

    <template v-else>
      <!-- 2. Ton nombre FIRE -->
      <section aria-labelledby="titre-nombre" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="fire-number">
        <div class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-nombre" class="text-h3 text-ink">{{ t('firePage.number.title') }}</h2>
          <p class="mt-1 text-sm text-ink-3">{{ t('firePage.number.lead', { expenses: formatAmount(expenses.value), rate: formatDecimal(withdrawalRate), multiple: formatDecimal(100 / withdrawalRate) }) }}</p>
        </div>
        <div class="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <div>
            <p class="text-sm text-ink-2">{{ t('firePage.number.label') }}</p>
            <p class="mt-1 text-4xl font-bold tabular-nums text-ink">{{ formatAmount(plan.number) }}</p>
            <p class="mt-4 text-sm text-ink-2">{{ t('firePage.number.financial') }}</p>
            <p class="mt-0.5 text-xl font-semibold tabular-nums text-ink">{{ formatAmount(financial) }}</p>
            <p class="mt-1 text-xs text-ink-3">{{ t('firePage.number.financialHint') }}</p>
            <div class="mt-4">
              <div class="flex items-baseline justify-between gap-3">
                <span class="text-sm font-semibold text-ink">{{ t('firePage.number.progress', { share: percent(Math.min(plan.main.progress, 1)) }) }}</span>
              </div>
              <div
                class="mt-2 h-3 overflow-hidden rounded-full bg-line"
                role="progressbar"
                :aria-valuenow="Math.round(Math.min(plan.main.progress, 1) * 100)"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-label="t('firePage.number.progressLabel')"
              >
                <div class="h-full rounded-full" :class="plan.main.progress >= 1 ? 'bg-success' : 'bg-accent'" :style="{ width: `${Math.min(plan.main.progress, 1) * 100}%` }"></div>
              </div>
            </div>
          </div>
          <!-- Paliers : Lean, FIRE, Fat -->
          <ul class="grid gap-3 sm:grid-cols-3">
            <li v-for="level in plan.levels" :key="level.key" class="rounded-lg border p-4" :class="level.key === 'fire' ? 'border-accent' : 'border-line'" :data-testid="`fire-level-${level.key}`">
              <p class="font-semibold text-ink">{{ t(`firePage.levels.${level.key}.name`) }}</p>
              <p class="mt-0.5 text-xs text-ink-3">{{ t(`firePage.levels.${level.key}.hint`) }}</p>
              <p class="mt-3 text-lg font-semibold tabular-nums text-ink">{{ formatAmount(level.target) }}</p>
              <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <div class="h-full rounded-full" :class="level.progress >= 1 ? 'bg-success' : 'bg-accent'" :style="{ width: `${Math.min(level.progress, 1) * 100}%` }"></div>
              </div>
              <p class="mt-2 text-sm tabular-nums" :class="level.months === 0 ? 'font-semibold text-success' : 'text-ink-2'">{{ when(level) }}</p>
            </li>
          </ul>
        </div>
      </section>

      <!-- Ce que tes revenus couvrent déjà : onglet income, 12 derniers mois (components/fire/FireIncome.vue) -->
      <FireIncome :expenses="expenses.value" :today="today" />

      <!-- 3. Ta date d'indépendance -->
      <section aria-labelledby="titre-date" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="fire-date">
        <div class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-date" class="text-h3 text-ink">{{ t('firePage.date.title') }}</h2>
        </div>
        <div class="p-4 sm:p-6">
          <p class="max-w-3xl text-lg text-ink" data-testid="fire-date-sentence">{{ dateSentence }}</p>
          <p class="mt-1 text-sm text-ink-3">{{ t('firePage.date.assumption', { monthly: formatAmount(monthly.value), rate: formatDecimal(rate), inflation: formatDecimal(inflation), real: formatDecimal(plan.real) }) }}</p>
          <!-- Leviers -->
          <ul class="mt-5 grid gap-3 md:grid-cols-2">
            <li class="rounded-lg bg-wash p-4" data-testid="fire-lever-more">
              <p class="font-semibold text-ink">{{ t('firePage.levers.more.title', { amount: formatAmount(plan.levers.more.extra) }) }}</p>
              <p class="mt-1 text-sm text-ink-2">{{ leverText(plan.levers.more) }}</p>
            </li>
            <li class="rounded-lg bg-wash p-4" data-testid="fire-lever-less">
              <p class="font-semibold text-ink">{{ t('firePage.levers.less.title', { share: percent(plan.levers.less.share) }) }}</p>
              <p class="mt-1 text-sm text-ink-2">
                {{ t('firePage.levers.less.detail', { saved: formatAmount(plan.levers.less.saved), number: formatAmount(plan.levers.less.number) }) }}
                {{ leverText(plan.levers.less) }}
              </p>
            </li>
          </ul>
          <!-- Ce que coûte une dépense, une fois ou chaque mois (components/fire/FireSpending.vue) -->
          <FireSpending
            :financial="financial"
            :expenses="expenses.value"
            :monthly="monthly.value"
            :rate="rate"
            :inflation="inflation"
            :withdrawal-rate="withdrawalRate"
          />
          <!-- Trajectoire -->
          <div v-if="isChartVisible('models-fire-path')" class="mt-8">
            <p class="text-sm font-medium text-ink">{{ t('firePage.path.title') }}</p>
            <BaseChart class="mt-2" :option="pathChart" :height="320" :label="pathSummary" />
          </div>
          <!-- Taux d'épargne -->
          <div v-if="curve && isChartVisible('models-fire-savings')" class="mt-8" data-testid="fire-savings-curve">
            <p class="text-sm font-medium text-ink">{{ t('firePage.savings.title') }}</p>
            <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ savingsLead }}</p>
            <BaseChart class="mt-2" :option="savingsChart" :height="300" :label="t('firePage.savings.summary')" />
          </div>
        </div>
      </section>

      <!-- Dans quel ordre retirer, à ta date FIRE : enveloppes et dates clés (components/fire/FireOrder.vue) -->
      <FireOrder :portfolio="portfolio.data.value" :fire-iso="fireIso" />

      <!-- 4. Coast FIRE et Barista FIRE -->
      <section aria-labelledby="titre-paliers" class="mt-10 rounded-xl border border-line bg-paper shadow-soft">
        <div class="border-b border-line px-4 py-4 sm:px-6">
          <h2 id="titre-paliers" class="text-h3 text-ink">{{ t('firePage.steps.title') }}</h2>
        </div>
        <div class="grid gap-4 p-4 sm:p-6 md:grid-cols-2">
          <article class="rounded-lg border border-line p-4" data-testid="fire-coast">
            <h3 class="font-semibold text-ink">{{ t('firePage.coast.name') }}</h3>
            <p class="mt-1 text-sm text-ink-2">{{ t('firePage.coast.lead', { age: pensionAge }) }}</p>
            <template v-if="plan.coast">
              <p class="mt-3 text-lg font-semibold tabular-nums text-ink">{{ formatAmount(plan.coast.target) }}</p>
              <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <div class="h-full rounded-full" :class="plan.coast.progress >= 1 ? 'bg-success' : 'bg-accent'" :style="{ width: `${Math.min(plan.coast.progress, 1) * 100}%` }"></div>
              </div>
              <p class="mt-2 text-sm" :class="plan.coast.months === 0 ? 'font-semibold text-success' : 'text-ink-2'">
                {{ plan.coast.months === null ? t('firePage.coast.notBefore', { age: pensionAge }) : when(plan.coast) }}
              </p>
            </template>
            <p v-else class="mt-3 text-sm text-ink-3">{{ plan.age !== null ? t('firePage.coast.retired') : t('firePage.coast.needBirth') }}</p>
          </article>
          <article class="rounded-lg border border-line p-4" data-testid="fire-barista">
            <h3 class="font-semibold text-ink">{{ t('firePage.barista.name') }}</h3>
            <p class="mt-1 text-sm text-ink-2">{{ t('firePage.barista.lead') }}</p>
            <template v-if="plan.barista">
              <p class="mt-3 text-lg font-semibold tabular-nums text-ink">{{ formatAmount(plan.barista.target) }}</p>
              <p class="text-xs text-ink-3">{{ t('firePage.barista.detail', { partTime: formatAmount(plan.barista.partTime) }) }}</p>
              <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                <div class="h-full rounded-full" :class="plan.barista.progress >= 1 ? 'bg-success' : 'bg-accent'" :style="{ width: `${Math.min(plan.barista.progress, 1) * 100}%` }"></div>
              </div>
              <p class="mt-2 text-sm" :class="plan.barista.months === 0 ? 'font-semibold text-success' : 'text-ink-2'">{{ when(plan.barista) }}</p>
            </template>
            <p v-else class="mt-3 text-sm text-ink-3">{{ t('firePage.barista.needPartTime') }}</p>
          </article>
        </div>
      </section>

      <!-- 5. Le pont jusqu'à la retraite : pension estimée, capital nécessaire avant et après (components/fire/FireBridge.vue) -->
      <FireBridge
        :financial="financial"
        :expenses="expenses.value"
        :monthly="monthly.value"
        :rate="rate"
        :inflation="inflation"
        :withdrawal-rate="withdrawalRate"
        :pension-age="pensionAge"
        :birth-year="fireSettings.birthYear ?? null"
        :today="today"
      />

      <!-- 6. Ta retraite selon l'âge de départ : estimations d'info-retraite.fr, cumul touché et placé (components/fire/FirePensionAges.vue) -->
      <FirePensionAges :birth-year="fireSettings.birthYear ?? null" :pension-age="pensionAge" />
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../components/charts/BaseChart.vue'
import FireBridge from '../components/fire/FireBridge.vue'
import FirePensionAges from '../components/fire/FirePensionAges.vue'
import { useTable } from '../composables/useTable.js'
import { useTheme } from '../composables/useTheme.js'
import FireIncome from '../components/fire/FireIncome.vue'
import { budgetSavings } from '../lib/budgetSavings.js'
import { firePathOption, savingsCurveOption } from '../lib/charts/fire.js'
import { displayCurrency } from '../lib/displayCurrency.js'
import { FIRE_DEFAULTS, firePath, firePlan, savingsRateCurve } from '../lib/fire.js'
import { FIRE_LIMITS, fireError, fireSettings, updateFire } from '../lib/fireSettings.js'
import FireSpending from '../components/fire/FireSpending.vue'
import { currencyLabel, formatAmount, formatDecimal, formatMonthKey, formatNumber, percent } from '../lib/format.js'
import { goalFor, profileGoal, updateGoal } from '../lib/goal.js'
import { isChartVisible } from '../lib/hiddenCharts.js'
import { chartInk } from '../lib/palette.js'
import { averageContribution } from '../lib/simulation.js'
import { currentAmounts } from '../lib/target.js'
import { splitUsage, usageSubtypes } from '../lib/usageWealth.js'
import FireOrder from '../components/fire/FireOrder.vue'

const { t } = useI18n()
const theme = useTheme()

const INPUT = 'w-full rounded-lg border border-line-strong bg-paper px-3 py-2 tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const today = new Date().toISOString().slice(0, 10)
const thisYear = Number(today.slice(0, 4))

const portfolio = useTable('portfolio')
const inout = useTable('inout') // facultative : épargne mensuelle proposée
const budget = useTable('budget') // facultative : dépenses et revenus du mois

const loading = computed(() => !portfolio.data.value && !portfolio.error.value)

// Patrimoine financier net : sans le patrimoine d'usage ; sans colonne Sub Asset, tout le patrimoine net
const financial = computed(() => {
  const split = splitUsage(portfolio.data.value, usageSubtypes.value, 'net')
  if (split) return split.financial
  return currentAmounts(portfolio.data.value, 'types', 'net')?.total ?? null
})

// Budget du mois (onglet budget) : revenus, épargne, dépenses ; null sans onglet ou sans flux
const month = computed(() => {
  try {
    return budget.data.value ? budgetSavings(budget.data.value) : null
  } catch {
    return null
  }
})
const suggestedContribution = computed(() => {
  try {
    return averageContribution(inout.data.value)
  } catch {
    return null
  }
})

// Réglages : ceux du profil, sinon l'onglet budget, sinon les valeurs par défaut (chacun dit d'où il vient)
const mine = computed(() => goalFor(profileGoal.value, displayCurrency.value))
const expenses = computed(() => {
  if (typeof fireSettings.value.expenses === 'number') return { value: fireSettings.value.expenses, source: 'mine' }
  if (month.value?.expenses > 0) return { value: month.value.expenses * 12, source: 'budget' }
  return { value: null, source: 'none' }
})
const monthly = computed(() => {
  if (mine.value.monthly !== null) return { value: mine.value.monthly, source: 'goal' }
  if (suggestedContribution.value !== null) return { value: suggestedContribution.value, source: 'inout' }
  if (month.value?.savingsFound) return { value: month.value.savings, source: 'budget' }
  return { value: 0, source: 'none' }
})
const rate = computed(() => mine.value.rate ?? FIRE_DEFAULTS.rate)
const inflation = computed(() => fireSettings.value.inflation ?? FIRE_DEFAULTS.inflation)
const withdrawalRate = computed(() => fireSettings.value.withdrawalRate ?? FIRE_DEFAULTS.withdrawalRate)
const pensionAge = computed(() => fireSettings.value.pensionAge ?? FIRE_DEFAULTS.pensionAge)

const plan = computed(() =>
  financial.value === null || !(expenses.value.value > 0)
    ? null
    : firePlan({
        financial: financial.value,
        expenses: expenses.value.value,
        monthly: monthly.value.value,
        rate: rate.value,
        inflation: inflation.value,
        withdrawalRate: withdrawalRate.value,
        birthYear: fireSettings.value.birthYear ?? null,
        pensionAge: pensionAge.value,
        partTime: fireSettings.value.partTime ?? null,
        today,
      }),
)

/* ---------- Champs des hypothèses ---------- */

/** Champ vide -> null ; sinon le nombre, arrondi au pas et borné. */
function parse(raw, { min, max, step = 1 }) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  if (text === '' || !Number.isFinite(value)) return null
  return Math.min(max, Math.max(min, Math.round(value / step) * step))
}
const setFire = (key, step) => (raw) => updateFire({ [key]: parse(raw, { ...FIRE_LIMITS[key], step }) })
const setGoal = (key, limits) => (raw) => updateGoal({ [key]: parse(raw, limits) }, displayCurrency.value)

const sourceHint = (key, source, values = {}) => t(`firePage.settings.${key}.${source}`, values)
// Dépenses : vide, celles de l'onglet budget (12 fois celles du mois) ; sinon il faut les indiquer
const expensesHint = computed(() => {
  const fromBudget = month.value?.expenses > 0 ? formatAmount(month.value.expenses * 12) : null
  if (fromBudget) return sourceHint('expenses', 'budget', { amount: fromBudget })
  return sourceHint('expenses', 'none')
})
const fields = computed(() => [
  {
    id: 'fire-depenses',
    label: t('firePage.settings.expenses.label', { currency: currencyLabel() }),
    value: fireSettings.value.expenses,
    placeholder: month.value?.expenses > 0 ? String(Math.round(month.value.expenses * 12)) : '',
    hint: expensesHint.value,
    min: 0,
    max: FIRE_LIMITS.expenses.max,
    step: 100,
    set: setFire('expenses', 1),
  },
  {
    id: 'fire-retrait',
    label: t('firePage.settings.withdrawalRate.label'),
    value: fireSettings.value.withdrawalRate,
    placeholder: String(FIRE_DEFAULTS.withdrawalRate),
    unit: '%',
    hint: t('firePage.settings.withdrawalRate.hint', { multiple: formatDecimal(100 / withdrawalRate.value) }),
    min: 1,
    max: 10,
    step: 0.1,
    set: setFire('withdrawalRate', 0.1),
  },
  {
    id: 'fire-epargne',
    label: t('firePage.settings.monthly.label', { currency: currencyLabel() }),
    value: mine.value.monthly,
    placeholder: suggestedContribution.value !== null ? String(Math.round(suggestedContribution.value)) : '0',
    hint: sourceHint('monthly', monthly.value.source, { amount: formatAmount(monthly.value.value) }),
    min: 0,
    max: 1e9,
    step: 50,
    set: setGoal('monthly', { min: 0, max: 1e9, step: 1 }),
  },
  {
    id: 'fire-rendement',
    label: t('firePage.settings.rate.label'),
    value: mine.value.rate,
    placeholder: String(FIRE_DEFAULTS.rate),
    unit: t('targetPage.settings.ratePerYear'),
    hint: t('firePage.settings.rate.hint'),
    min: -20,
    max: 50,
    step: 0.1,
    set: setGoal('rate', { min: -20, max: 50, step: 0.1 }),
  },
  {
    id: 'fire-inflation',
    label: t('firePage.settings.inflation.label'),
    value: fireSettings.value.inflation,
    placeholder: String(FIRE_DEFAULTS.inflation),
    unit: t('targetPage.settings.ratePerYear'),
    hint: t('firePage.settings.inflation.hint'),
    min: -5,
    max: 20,
    step: 0.1,
    set: setFire('inflation', 0.1),
  },
  {
    id: 'fire-naissance',
    label: t('firePage.settings.birthYear.label'),
    value: fireSettings.value.birthYear,
    placeholder: '',
    hint: plan.value?.age !== null && plan.value?.age !== undefined ? t('firePage.settings.birthYear.age', { age: plan.value.age }) : t('firePage.settings.birthYear.hint'),
    min: 1900,
    max: thisYear,
    step: 1,
    set: setFire('birthYear', 1),
  },
  {
    id: 'fire-retraite',
    label: t('firePage.settings.pensionAge.label'),
    value: fireSettings.value.pensionAge,
    placeholder: String(FIRE_DEFAULTS.pensionAge),
    hint: t('firePage.settings.pensionAge.hint'),
    min: 40,
    max: 80,
    step: 1,
    set: setFire('pensionAge', 1),
  },
  {
    id: 'fire-temps-partiel',
    label: t('firePage.settings.partTime.label', { currency: currencyLabel() }),
    value: fireSettings.value.partTime,
    placeholder: '',
    hint: t('firePage.settings.partTime.hint'),
    min: 0,
    max: FIRE_LIMITS.partTime.max,
    step: 50,
    set: setFire('partTime', 1),
  },
  {
    id: 'fire-pension',
    label: t('firePage.settings.pension.label', { currency: currencyLabel() }),
    value: fireSettings.value.pension,
    placeholder: '',
    hint: t('firePage.settings.pension.hint'),
    min: 0,
    max: FIRE_LIMITS.pension.max,
    step: 50,
    set: setFire('pension', 1),
  },
])

/* ---------- Textes ---------- */

/** « 14 ans et 3 mois », « 8 mois », « 3 ans ». */
function duration(months) {
  const years = Math.floor(months / 12)
  const rest = months % 12
  const y = t('firePage.durationYears', { n: years }, years)
  const m = t('firePage.durationMonths', { n: rest }, rest)
  if (!years) return m
  if (!rest) return y
  return t('firePage.durationJoin', { years: y, months: m })
}

/** Quand un palier est atteint : « Atteint », « mars 2041 · dans 14 ans et 3 mois · à 55 ans », « Pas avant 100 ans ». */
function when(step) {
  if (step.months === 0) return t('firePage.reached')
  if (step.months === null) return t('firePage.never')
  const parts = [formatMonthKey(step.date), t('firePage.in', { duration: duration(step.months) })]
  if (step.age !== null) parts.push(t('firePage.atAge', { age: Math.floor(step.age) }))
  return parts.join(' · ')
}

const dateSentence = computed(() => {
  const main = plan.value.main
  if (main.months === 0) return t('firePage.date.reached')
  if (main.months === null) return t('firePage.date.never')
  const sentence = t('firePage.date.sentence', { date: formatMonthKey(main.date), duration: duration(main.months) })
  return main.age !== null ? `${sentence} ${t('firePage.date.age', { age: Math.floor(main.age) })}` : sentence
})

// « 2 ans et 4 mois plus tôt » ; sans date d'aujourd'hui (pas avant 100 ans), le délai avec le levier
const leverText = (lever) => {
  if (plan.value.main.months === 0) return t('firePage.reached')
  if (lever.months === null) return t('firePage.never')
  if (lever.gain === null) return t('firePage.levers.reachable', { duration: duration(lever.months) })
  return t('firePage.levers.gain', { duration: duration(lever.gain) })
}

/* ---------- Graphiques ---------- */

// Trajectoire jusqu'au palier Fat (ou FIRE) atteint, plus quelques années ; entre 10 et 60 ans
const pathYears = computed(() => {
  const months = plan.value.levels.find((level) => level.key === 'fat').months ?? plan.value.main.months
  return Math.min(60, Math.max(10, Math.ceil((months ?? 0) / 12) + 3))
})
const ink = computed(() => chartInk(theme.isDark.value ? 'dark' : 'light'))
const pathChart = computed(() =>
  firePathOption(firePath({ start: financial.value, monthly: monthly.value.value, rate: plan.value.real, fromYear: thisYear, years: pathYears.value }), plan.value.levels, ink.value),
)
const pathSummary = computed(() => t('firePage.path.summary', { number: formatAmount(plan.value.number), years: formatNumber(pathYears.value) }))

// Taux d'épargne : avec les revenus de l'onglet budget seulement
const RATES = Array.from({ length: 16 }, (_, i) => (i + 1) * 0.05)
const curve = computed(() =>
  month.value?.income > 0
    ? savingsRateCurve({ income: month.value.income, financial: financial.value, rates: RATES, rate: rate.value, inflation: inflation.value, withdrawalRate: withdrawalRate.value })
    : null,
)
const myPoint = computed(() => {
  const share = month.value?.rate
  if (share === null || share === undefined || !curve.value) return null
  const [point] = savingsRateCurve({ income: month.value.income, financial: financial.value, rates: [share], rate: rate.value, inflation: inflation.value, withdrawalRate: withdrawalRate.value })
  return point.years === null ? null : point
})
const savingsChart = computed(() => savingsCurveOption(curve.value, myPoint.value, ink.value))
const savingsLead = computed(() =>
  myPoint.value
    ? t('firePage.savings.leadMine', { income: formatAmount(month.value.income), rate: percent(myPoint.value.rate), years: formatDecimal(myPoint.value.years) })
    : t('firePage.savings.lead', { income: formatAmount(month.value.income) }),
)

// Date regardée pour l'ordre de retrait : ta date FIRE (premier du mois), sinon aujourd'hui
const fireIso = computed(() => (plan.value?.main.date ? `${plan.value.main.date}-01` : today))
</script>
