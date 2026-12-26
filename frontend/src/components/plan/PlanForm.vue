<!--
  Formulaire « Ton plan », dans le menu de gauche de Plan (views/PlanLayout.vue) : tout ce que les pages de Plan te
  demandent, saisi ici une seule fois, rangé en groupes repliables (lib/planForm.js). Groupe replié : ses valeurs.
  - valeurs du plan (composables/usePlan.js), sur ton compte ; montant, date ou versement laissé vide : calculé ;
  - dépenses, pension, temps partiel, année de naissance, âge de la retraite (lib/fireSettings.js), sur ton compte ;
  - fin des versements et retraits avant la date (lib/modelTarget.js), sur ton compte ;
  - hausse du versement, prêt, frais, durée des retraits (lib/monteCarloSettings.js), dans ce navigateur.
  « Essayer » : les valeurs du plan changent sur cette page seulement ; les autres sont grisées pendant l'essai.
  Props : `units` : choix monnaie d'aujourd'hui / courante (pages qui projettent) ; `trials` : propose l'essai.
  Montants des résumés avec formatAmount (masqués par Privacy). Hors du PDF : le layout y écrit le résumé.
-->
<template>
  <section
    class="mt-4 rounded-xl border lg:mt-6"
    :class="trial ? 'border-warning bg-paper' : 'border-line bg-paper'"
    :aria-label="trial ? t('planBar.trialTitle') : t('planBar.title')"
    data-testid="plan-form"
    data-pdf-ignore
  >
    <div class="border-line px-3 py-2 lg:rounded-t-xl lg:border-b" :class="[trial ? '' : 'bg-accent-wash', unfolded ? 'rounded-t-xl border-b' : 'rounded-xl lg:rounded-b-none']">
      <div class="flex items-center justify-between gap-2">
        <p class="font-semibold" :class="trial ? 'text-warning' : 'text-accent'">{{ trial ? t('planBar.trialTitle') : t('planBar.title') }}</p>
        <!-- Sur petit écran, replié : la page d'abord -->
        <button
          type="button"
          class="text-sm font-semibold text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
          :aria-expanded="unfolded"
          aria-controls="plan-groupes"
          data-testid="plan-unfold"
          @click="unfolded = !unfolded"
        >
          {{ unfolded ? t('simulationPage.hide') : t('simulationPage.show') }}
        </button>
      </div>
      <p class="text-xs text-ink-3" :class="unfolded ? '' : 'max-lg:hidden'">{{ trying ? t('planBar.trialLead') : t('planBar.lead') }}</p>
      <div v-if="trials && ready" class="mt-2 flex flex-wrap gap-2">
        <template v-if="trial">
          <AppButton size="sm" data-testid="plan-keep" @click="keep">{{ t('planBar.keep') }}</AppButton>
          <AppButton variant="secondary" size="sm" data-testid="plan-drop" @click="stop">{{ t('planBar.drop') }}</AppButton>
        </template>
        <AppButton v-else variant="secondary" size="sm" :aria-pressed="trying" data-testid="plan-try" @click="asked = !asked">
          {{ trying ? t('planBar.stopTrying') : t('planBar.try') }}
        </AppButton>
      </div>
    </div>

    <div id="plan-groupes" :class="unfolded ? '' : 'max-lg:hidden'">
    <p v-if="!ready" role="status" class="px-3 py-3 text-sm text-ink-2">{{ t('planBar.loading') }}</p>
    <template v-else>
      <details
        v-for="group in groups"
        :key="group.key"
        :ref="(el) => (elements[group.key] = el)"
        class="border-b border-line last:border-b-0"
        :open="opened[group.key]"
        :data-testid="`plan-group-${group.key}`"
        @toggle="opened[group.key] = $event.target.open"
      >
        <summary class="cursor-pointer select-none px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <span class="text-sm font-semibold text-ink">{{ group.title }}</span>
          <span class="block text-xs tabular-nums" :class="group.changed ? 'text-warning' : 'text-ink-3'" :data-testid="`plan-summary-${group.key}`">{{ group.text }}</span>
        </summary>
        <div class="grid gap-x-4 gap-y-4 px-3 pb-4 pt-1 sm:grid-cols-2 lg:grid-cols-1">
          <template v-for="field in fields[group.key]" :key="field.id">
            <p v-if="field.heading" class="border-t border-line pt-3 text-xs font-semibold uppercase tracking-wide text-ink-3 sm:col-span-2 lg:col-span-1">{{ field.heading }}</p>
            <div v-else>
              <label :for="field.id" class="block text-sm text-ink-2">{{ field.label }}</label>
              <AppSelect
                v-if="field.select"
                :id="field.id"
                :model-value="plan.source"
                display="block"
                class="mt-1"
                :aria-describedby="`${field.id}-aide`"
                @update:model-value="field.set($event)"
              >
                <optgroup :label="t('testedPortfolio.source.mine')">
                  <option value="today">{{ t('testedPortfolio.source.today') }}</option>
                  <option value="target">{{ t('testedPortfolio.source.target') }}</option>
                </optgroup>
                <optgroup :label="t('testedPortfolio.source.models')">
                  <option v-for="model in MODEL_CHOICES" :key="model.key" :value="`model:${model.key}`">{{ model.name }}</option>
                </optgroup>
              </AppSelect>
              <input
                v-else
                :id="field.id"
                :key="`${field.id}-${field.value}`"
                :type="field.type ?? 'number'"
                :min="field.min"
                :max="field.max"
                :step="field.step"
                :value="field.value ?? ''"
                :placeholder="field.placeholder"
                :disabled="trying && !field.trialable"
                :inputmode="(field.type ?? 'number') === 'number' ? 'decimal' : undefined"
                class="mt-1 w-full rounded-lg border border-line-strong bg-paper px-2 py-1.5 text-sm tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                :aria-describedby="`${field.id}-aide`"
                @change="field.set($event.target.value)"
              />
              <p :id="`${field.id}-aide`" class="mt-1 text-xs text-ink-3">{{ field.hint }}</p>
              <p v-if="field.instead" class="mt-1 text-xs text-warning">{{ field.instead }}</p>
              <button
                v-for="action in field.actions"
                :key="action.key"
                type="button"
                class="mr-3 mt-1 text-xs font-semibold text-accent underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                :data-testid="`${field.id}-${action.key}`"
                @click="action.run"
              >
                {{ action.label }}
              </button>
            </div>
          </template>
        </div>
      </details>
    </template>

    <p v-if="error || fireError || targetError" role="alert" class="px-3 py-2 text-sm text-danger">{{ t('planBar.saveError', { message: error || fireError || targetError }) }}</p>

    <div v-if="units && ready" class="border-t border-line px-3 py-3">
      <SegmentedControl :model-value="planUnit" :options="unitOptions" :label="t('planBar.unit')" compact @update:model-value="setPlanUnit" />
      <p class="mt-1 text-xs text-ink-3">{{ t(`planBar.unitHelp.${planUnit}`, { inflation: formatDecimal(current.inflation) }) }}</p>
    </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../ui/AppButton.vue'
import AppSelect from '../ui/AppSelect.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import { useExpenses } from '../../composables/useExpenses.js'
import { usePlan } from '../../composables/usePlan.js'
import { usePlanSummary } from '../../composables/usePlanSummary.js'
import { MODEL_CHOICES } from '../../lib/backtest.js'
import { displayCurrency } from '../../lib/displayCurrency.js'
import { estateSettings, updateEstate } from '../../lib/estateSettings.js'
import { FIRE_DEFAULTS } from '../../lib/fire.js'
import { FIRE_LIMITS, fireError, fireSettings, updateFire } from '../../lib/fireSettings.js'
import { currencyLabel, currencySymbol, formatAmount, formatDecimal, formatMonthYear } from '../../lib/format.js'
import { GOAL_LIMITS } from '../../lib/goal.js'
import { modelTarget, targetError, updateTarget } from '../../lib/modelTarget.js'
import { savedSimulation, saveSimulationSetting, simulationVersion } from '../../lib/monteCarloSettings.js'
import { PLAN_DEFAULTS, PLAN_UNITS, parsePlanNumber, planUnit, setPlanUnit } from '../../lib/plan.js'
import { requestedGroup } from '../../lib/planForm.js'
import { WITHDRAWAL_DEFAULTS } from '../../lib/withdrawals.js'

const props = defineProps({
  units: { type: Boolean, default: false },
  trials: { type: Boolean, default: true },
})

const { t } = useI18n()
const { ready, base, current, sheet, page, trial, set, setTrial, followSheet, keepTrial, dropTrial, error } = usePlan()
const { expenses, fromBudget } = useExpenses()
const groups = usePlanSummary()

const thisYear = Number(new Date().toISOString().slice(0, 4))
const unitOptions = computed(() => PLAN_UNITS.map((unit) => ({ value: unit, label: t(`planBar.units.${unit}`) })))

/* ---------- Groupes ouverts ; un bouton d'une page en ouvre un (PlanLink.vue) ---------- */

const unfolded = ref(false)
const opened = reactive({})
const elements = {}
const askedAtStart = requestedGroup.value?.at ?? 0
watch(requestedGroup, async (request) => {
  if (!request || request.at === askedAtStart) return
  unfolded.value = true
  opened[request.key] = true
  await nextTick()
  elements[request.key]?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
})

/* ---------- Essai : sur cette page seulement ---------- */

const asked = ref(false)
const trying = computed(() => props.trials && (asked.value || Boolean(trial.value)))
watch(page, () => (asked.value = false))

async function keep() {
  if (await keepTrial()) asked.value = false
}
function stop() {
  dropTrial()
  asked.value = false
}

const plan = computed(() => (trying.value ? current.value : base.value))
const put = (key, value) => (trying.value ? setTrial(key, value) : set(key, value))

/* ---------- Champs ---------- */

/** Champ vide -> null ; sinon le nombre, arrondi au pas et borné. */
function parse(raw, { min, max, step = 1 }) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  if (text === '' || !Number.isFinite(value)) return null
  return Math.min(max, Math.max(min, Math.round(Math.round(value / step) * step * 1e6) / 1e6))
}

const solvedHint = (key) => {
  if (key !== 'date') return t(`planBar.hints.${key}Solved`)
  return plan.value.unreachable ? t('planBar.hints.dateNever') : t('planBar.hints.dateSolved', { date: formatMonthYear(plan.value.date) })
}

function planHint(key) {
  const origin = plan.value.origin[key]
  if (origin === 'solved') return solvedHint(key)
  if (key === 'date') {
    if (origin === 'sheet') return t('planBar.hints.dateSheet')
    const years = Math.round(plan.value.months / 12)
    return origin === 'default' ? t('planBar.hints.dateDefault', { years }) : t('planBar.hints.date', { years }, years)
  }
  if (key === 'rate' || key === 'inflation' || key === 'withdrawalRate') return t(`planBar.hints.${key}`, { value: formatDecimal(PLAN_DEFAULTS[key]) })
  if (origin === 'mine') return t(`planBar.hints.${key}`)
  return t(`planBar.hints.${key}${origin === 'sheet' ? 'Sheet' : 'None'}`)
}

/** Boutons sous un champ : le faire calculer, ou reprendre ce que propose ta feuille. */
function actionsOf(key) {
  const out = []
  const solved = plan.value.origin[key] === 'solved'
  if (['amount', 'date', 'monthly'].includes(key) && !solved) out.push({ key: 'solve', label: t('planBar.solve'), run: () => put(key, null) })
  const proposed = key === 'monthly' ? sheet.value.average : key === 'start' ? sheet.value.start : null
  if (proposed !== null && plan.value.origin[key] !== 'sheet' && !trying.value) {
    out.push({ key: 'sheet', label: t(`planBar.follow.${key}`, { amount: formatAmount(proposed) }), run: () => followSheet(key) })
  }
  return out
}

const TEXT = {
  amount: formatAmount,
  start: formatAmount,
  monthly: formatAmount,
  date: (value) => (value ? formatMonthYear(value) : t('planBar.unreachable')),
  rate: (value) => `${formatDecimal(value)} %`,
  inflation: (value) => `${formatDecimal(value)} %`,
  withdrawalRate: (value) => `${formatDecimal(value)} %`,
}

/** Champ du plan : un champ laissé vide montre en gris la valeur utilisée (calculée, lue dans ta feuille ou par défaut). */
function planField(key, label, { step, round = step } = {}) {
  const value = plan.value.origin[key] === 'mine' ? plan.value[key] : ''
  const changed = Boolean(trial.value) && current.value[key] !== base.value[key]
  const common = {
    id: `plan-${key}`,
    label,
    value,
    trialable: true,
    hint: planHint(key),
    actions: actionsOf(key),
    instead: changed ? t('planBar.instead', { value: TEXT[key](base.value[key]) }) : '',
  }
  if (key === 'date') {
    // Une année à moitié tapée (« 0020 ») ou une date passée : on attend la suite
    const change = (raw) => (raw === '' || raw > sheet.value.from) && put('date', raw || null)
    return { ...common, type: 'date', min: `${thisYear}-01-01`, max: '2150-12-31', set: change }
  }
  return { ...common, min: GOAL_LIMITS[key].min, max: GOAL_LIMITS[key].max, step, placeholder: String(plan.value[key]), set: (raw) => put(key, parsePlanNumber(key, raw, round)) }
}

/** Champ gardé avec FIRE (sur ton compte). */
function fireField(id, key, label, { hint, placeholder = '', step = 1, min = FIRE_LIMITS[key].min, max = FIRE_LIMITS[key].max, value = fireSettings.value[key] }) {
  return { id, label, hint, placeholder, step, min, max, value, set: (raw) => updateFire({ [key]: parse(raw, { min, max }) }) }
}

/** Champ gardé avec ta cible : fin des versements et retraits avant la date. */
function targetField(key, label, { min, max, step, round, placeholder, hint }) {
  return { id: `cible-${key}`, label, min, max, step, placeholder, hint, value: modelTarget.value[key], set: (raw) => updateTarget({ [key]: parse(raw, { min, max, step: round }) }) }
}

// Réglages de la simulation : relus à chaque saisie
const simulation = computed(() => (simulationVersion.value, savedSimulation(displayCurrency.value)))
function simulationField(id, key, label, { min, max, step, placeholder, hint }) {
  const set = (raw) => saveSimulationSetting(key, parse(raw, { min, max, step: 0.01 }), displayCurrency.value)
  return { id, label, min, max, step, placeholder, hint, value: simulation.value[key], set }
}

const expensesField = computed(() => ({
  ...fireField('fire-depenses', 'expenses', t('firePage.settings.expenses.label', { currency: currencyLabel() }), {
    min: 0,
    step: 100,
    value: expenses.value.source === 'mine' ? expenses.value.value : null,
    placeholder: fromBudget.value !== null ? String(Math.round(fromBudget.value)) : '',
    hint: fromBudget.value !== null ? t('firePage.settings.expenses.budget', { amount: formatAmount(fromBudget.value) }) : t('firePage.settings.expenses.none'),
  }),
  // L'ancienne valeur d'Estate ne doit pas revenir après une saisie ici
  set: (raw) => {
    if (estateSettings.value.lifestyle) updateEstate({ lifestyle: null })
    updateFire({ expenses: parse(raw, { ...FIRE_LIMITS.expenses, min: 0 }) })
  },
}))

const fields = computed(() => {
  const money = currencyLabel()
  const debt = sheet.value.positions?.debt
  return {
    goal: [planField('amount', t('planBar.fields.amount', { currency: money }), { step: 1000, round: 1 }), planField('date', t('planBar.fields.date'))],
    savings: [
      planField('start', t('planBar.fields.start', { currency: money }), { step: 1000, round: 1 }),
      planField('monthly', t('planBar.fields.monthly', { currency: money }), { step: 50, round: 1 }),
      targetField('monthlyEnd', t('targetPage.settings.monthlyEnd'), {
        min: thisYear, max: 2200, step: 1, round: 1, placeholder: (current.value.date ?? '').slice(0, 4), hint: t('targetPage.settings.monthlyEndEmpty'),
      }),
      simulationField('sim-hausse', 'extraGrowth', t('simulationPage.contributionGrowth'), {
        min: -20, max: 30, step: 0.5, placeholder: '0', hint: t('simulationPage.contributionGrowthHint'),
      }),
      simulationField('sim-pret', 'debtPayment', t('planBar.fields.debtPayment', { currency: currencySymbol() }), {
        min: 0, max: 1e9, step: 50, placeholder: '0', hint: debt > 0 ? t('simulationPage.hint.debt', { amount: formatAmount(debt) }) : t('simulationPage.hint.noDebt'),
      }),
    ],
    lifestyle: [
      expensesField.value,
      planField('withdrawalRate', t('planBar.fields.withdrawalRate'), { step: 0.1 }),
      simulationField('sim-duree', 'withdrawalYears', t('planBar.fields.withdrawalYears'), {
        min: 1, max: 60, step: 5, placeholder: String(WITHDRAWAL_DEFAULTS.years), hint: t('simulationPage.withdrawals.yearsHint'),
      }),
      fireField('fire-pension', 'pension', t('firePage.settings.pension.label', { currency: money }), { step: 50, hint: t('firePage.settings.pension.hint') }),
      fireField('fire-temps-partiel', 'partTime', t('firePage.settings.partTime.label', { currency: money }), { step: 50, hint: t('firePage.settings.partTime.hint') }),
      { id: 'retraits', heading: t('planBar.earlyWithdrawals') },
      targetField('withdrawal', t('targetPage.settings.withdrawal', { currency: money }), {
        min: 0, max: 1e9, step: 500, round: 1, placeholder: '0', hint: t('planBar.earlyWithdrawalsHint'),
      }),
      targetField('withdrawalStart', t('targetPage.settings.withdrawalStart'), { min: thisYear, max: 2200, step: 1, round: 1, placeholder: String(thisYear + 1), hint: '' }),
      targetField('withdrawalGrowth', t('targetPage.settings.withdrawalGrowth'), { min: -10, max: 20, step: 0.5, round: 0.1, placeholder: String(current.value.inflation), hint: '' }),
    ],
    assumptions: [
      planField('rate', t('planBar.fields.rate'), { step: 0.1 }),
      planField('inflation', t('planBar.fields.inflation'), { step: 0.1 }),
      simulationField('sim-frais', 'fees', t('planBar.fields.fees'), { min: 0, max: 10, step: 0.05, placeholder: '0.3', hint: t('simulationPage.feesHint') }),
    ],
    you: [
      fireField('fire-naissance', 'birthYear', t('firePage.settings.birthYear.label'), {
        min: 1900,
        max: thisYear,
        hint: fireSettings.value.birthYear ? t('firePage.settings.birthYear.age', { age: thisYear - fireSettings.value.birthYear }) : t('firePage.settings.birthYear.hint'),
      }),
      fireField('fire-retraite', 'pensionAge', t('firePage.settings.pensionAge.label'), {
        min: 40, max: 80, placeholder: String(FIRE_DEFAULTS.pensionAge), hint: t('firePage.settings.pensionAge.hint'),
      }),
    ],
    portfolio: [
      {
        id: 'plan-source',
        label: t('testedPortfolio.source.label'),
        select: true,
        set: (value) => put('source', value === 'today' ? null : value),
        hint: t(`testedPortfolio.source.${plan.value.source === 'today' ? 'todayHint' : plan.value.source === 'target' ? 'targetHint' : 'modelHint'}`),
      },
    ],
  }
})
</script>
