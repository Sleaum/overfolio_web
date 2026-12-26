<!--
  Page « Your plan » : tout ce que Plan demande, saisi ici une seule fois, en cartes (lib/planForm.js). Les champs liés
  sont encadrés ensemble, avec ce qui les relie et ce que cela donne ; chaque champ dit quelles pages l'utilisent
  (FIELD_PAGES).
  - valeurs du plan (composables/usePlan.js), sur ton compte ; montant, date ou versement laissé vide : calculé ;
  - dépenses, pension, temps partiel, année de naissance, âge de la retraite (lib/fireSettings.js), sur ton compte ;
  - fin des versements et retraits avant la date (lib/modelTarget.js), sur ton compte ;
  - hausse du versement, prêt, frais, durée des retraits (lib/monteCarloSettings.js), dans ce navigateur.
  « Essayer » : les valeurs du plan changent dans toute la rubrique sans être enregistrées ; les autres sont grisées.
  Montants des résultats avec formatAmount (masqués par Privacy).
-->
<template>
  <p v-if="!ready" role="status" class="text-ink-2">{{ t('planBar.loading') }}</p>
  <div v-else>
  <div data-testid="plan-form">
    <div data-pdf-ignore class="flex flex-wrap items-center gap-3 rounded-xl border p-3" :class="trying ? 'border-warning bg-paper' : 'border-line bg-accent-wash'">
      <p class="min-w-0 flex-1 text-sm" :class="trying ? 'text-warning' : 'text-ink-2'">{{ trying ? t('planBar.trialLead') : t('planBar.lead') }}</p>
      <template v-if="trial">
        <AppButton size="sm" data-testid="plan-keep" @click="keep">{{ t('planBar.keep') }}</AppButton>
        <AppButton variant="secondary" size="sm" data-testid="plan-drop" @click="stop">{{ t('planBar.drop') }}</AppButton>
      </template>
      <AppButton v-else variant="secondary" size="sm" :aria-pressed="trying" data-testid="plan-try" @click="asked = !asked">
        {{ trying ? t('planBar.stopTrying') : t('planBar.try') }}
      </AppButton>
    </div>
    <p v-if="error || fireError || targetError" role="alert" class="mt-3 text-sm text-danger">{{ t('planBar.saveError', { message: error || fireError || targetError }) }}</p>

    <section
      v-for="card in cards"
      :id="`plan-group-${card.key}`"
      :key="card.key"
      :ref="(el) => (elements[card.key] = el)"
      class="mt-6 scroll-mt-24 rounded-xl border border-line bg-paper shadow-soft"
      :aria-labelledby="`titre-${card.key}`"
      :data-testid="`plan-group-${card.key}`"
      data-pdf-ignore
    >
      <h2 :id="`titre-${card.key}`" class="border-b border-line px-4 py-3 text-h3 text-ink sm:px-6">{{ t(`planBar.groups.${card.key}`) }}</h2>
      <div class="space-y-4 p-4 sm:p-6">
        <div v-for="block in card.blocks" :key="block.key" :class="block.link ? 'rounded-lg border-l-4 border-accent bg-accent-wash p-3 sm:p-4' : ''" :data-testid="block.link ? `plan-linked-${block.key}` : undefined">
          <p v-if="block.link" class="mb-3 text-sm text-ink-2">
            <span class="mr-2 rounded-full border border-accent px-2 py-0.5 text-xs font-semibold text-accent">{{ t('planBar.linked') }}</span>{{ block.link }}
          </p>
          <div class="grid gap-x-4 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
            <div v-for="field in block.fields" :key="field.id" class="flex flex-col">
              <label :for="field.id" class="text-sm font-medium text-ink">
                {{ field.label }}
                <span v-if="field.solved" class="ml-1 rounded-full bg-paper px-2 py-0.5 text-xs font-semibold text-accent">{{ t('planBar.solved') }}</span>
              </label>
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
                class="mt-1 w-full rounded-lg border border-line-strong bg-paper px-3 py-2 tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                :aria-describedby="`${field.id}-aide`"
                @change="field.set($event.target.value)"
              />
              <p :id="`${field.id}-aide`" class="mt-1 text-xs text-ink-3">{{ field.hint }}</p>
              <p v-if="field.instead" class="mt-1 text-xs text-warning">{{ field.instead }}</p>
              <div v-if="field.actions?.length">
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
              <p class="mt-auto pt-2 text-xs text-ink-3" :data-testid="`${field.id}-pages`">{{ t('planBar.usedBy') }} <span class="font-semibold text-ink-2">{{ FIELD_PAGES[field.id].join(' · ') }}</span></p>
            </div>
          </div>
          <p v-if="block.result" class="mt-3 text-sm font-semibold tabular-nums text-ink" :data-testid="`plan-result-${block.key}`">{{ block.result }}</p>
        </div>
      </div>
    </section>
  </div>
  <PlanTarget :locked="trying" />
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import PlanTarget from './PlanTarget.vue'
import AppButton from '../ui/AppButton.vue'
import AppSelect from '../ui/AppSelect.vue'
import { useExpenses } from '../../composables/useExpenses.js'
import { usePlan } from '../../composables/usePlan.js'
import { MODEL_CHOICES } from '../../lib/backtest.js'
import { displayCurrency } from '../../lib/displayCurrency.js'
import { estateSettings, updateEstate } from '../../lib/estateSettings.js'
import { FIRE_DEFAULTS } from '../../lib/fire.js'
import { FIRE_LIMITS, fireError, fireSettings, updateFire } from '../../lib/fireSettings.js'
import { currencyLabel, currencySymbol, formatAmount, formatDecimal, formatMonthYear } from '../../lib/format.js'
import { GOAL_LIMITS } from '../../lib/goal.js'
import { modelTarget, targetError, updateTarget } from '../../lib/modelTarget.js'
import { savedSimulation, saveSimulationSetting, simulationVersion } from '../../lib/monteCarloSettings.js'
import { PLAN_DEFAULTS, parsePlanNumber } from '../../lib/plan.js'
import { FIELD_PAGES, PLAN_GROUPS, requestedGroup } from '../../lib/planForm.js'
import { WITHDRAWAL_DEFAULTS } from '../../lib/withdrawals.js'

const { t } = useI18n()
const { ready, base, current, sheet, trial, set, setTrial, followSheet, keepTrial, dropTrial, error } = usePlan()
const { expenses, fromBudget } = useExpenses()

const thisYear = Number(new Date().toISOString().slice(0, 4))

/* ---------- Groupe demandé depuis une autre page (PlanLink.vue) ---------- */

const elements = {}
async function reveal() {
  const key = requestedGroup.value
  if (!key || !ready.value) return
  await nextTick()
  // Après le défilement en haut de page du changement d'adresse
  setTimeout(() => (elements[key] ?? document.getElementById(`plan-group-${key}`))?.scrollIntoView?.({ block: 'start' }), 60)
  requestedGroup.value = null
}
onMounted(reveal)
watch([requestedGroup, ready], reveal)

/* ---------- Essai : dans toute la rubrique, sans enregistrer ---------- */

const asked = ref(false)
const trying = computed(() => asked.value || Boolean(trial.value))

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
    solved: plan.value.solved === key && !plan.value.unreachable,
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
  const byId = [
    planField('amount', t('planBar.fields.amount', { currency: money }), { step: 1000, round: 1 }), planField('date', t('planBar.fields.date')),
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
      expensesField.value,
      planField('withdrawalRate', t('planBar.fields.withdrawalRate'), { step: 0.1 }),
      simulationField('sim-duree', 'withdrawalYears', t('planBar.fields.withdrawalYears'), {
        min: 1, max: 60, step: 5, placeholder: String(WITHDRAWAL_DEFAULTS.years), hint: t('simulationPage.withdrawals.yearsHint'),
      }),
      fireField('fire-pension', 'pension', t('firePage.settings.pension.label', { currency: money }), { step: 50, hint: t('firePage.settings.pension.hint') }),
      fireField('fire-temps-partiel', 'partTime', t('firePage.settings.partTime.label', { currency: money }), { step: 50, hint: t('firePage.settings.partTime.hint') }),
      targetField('withdrawal', t('targetPage.settings.withdrawal', { currency: money }), {
        min: 0, max: 1e9, step: 500, round: 1, placeholder: '0', hint: t('planBar.earlyWithdrawalsHint'),
      }),
      targetField('withdrawalStart', t('targetPage.settings.withdrawalStart'), { min: thisYear, max: 2200, step: 1, round: 1, placeholder: String(thisYear + 1), hint: '' }),
      targetField('withdrawalGrowth', t('targetPage.settings.withdrawalGrowth'), { min: -10, max: 20, step: 0.5, round: 0.1, placeholder: String(current.value.inflation), hint: '' }),
      planField('rate', t('planBar.fields.rate'), { step: 0.1 }),
      planField('inflation', t('planBar.fields.inflation'), { step: 0.1 }),
      simulationField('sim-frais', 'fees', t('planBar.fields.fees'), { min: 0, max: 10, step: 0.05, placeholder: '0.3', hint: t('simulationPage.feesHint') }),
      fireField('fire-naissance', 'birthYear', t('firePage.settings.birthYear.label'), {
        min: 1900,
        max: thisYear,
        hint: fireSettings.value.birthYear ? t('firePage.settings.birthYear.age', { age: thisYear - fireSettings.value.birthYear }) : t('firePage.settings.birthYear.hint'),
      }),
      fireField('fire-retraite', 'pensionAge', t('firePage.settings.pensionAge.label'), {
        min: 40, max: 80, placeholder: String(FIRE_DEFAULTS.pensionAge), hint: t('firePage.settings.pensionAge.hint'),
      }),
      {
        id: 'plan-source',
        label: t('testedPortfolio.source.label'),
        select: true,
        set: (value) => put('source', value === 'today' ? null : value),
        hint: t(`testedPortfolio.source.${plan.value.source === 'today' ? 'todayHint' : plan.value.source === 'target' ? 'targetHint' : 'modelHint'}`),
      },
  ]
  return Object.fromEntries(byId.map((field) => [field.id, field]))
})

/* ---------- Cartes : les champs liés ensemble ---------- */

const cards = computed(() => {
  const pick = (...ids) => ids.map((id) => fields.value[id])
  const { real, withdrawalRate } = plan.value
  const spending = expenses.value.value
  const birth = fireSettings.value.birthYear
  const age = fireSettings.value.pensionAge ?? FIRE_DEFAULTS.pensionAge
  const layout = {
    goal: [{ key: 'goal', link: t('planBar.links.goal'), fields: pick('plan-start', 'plan-monthly', 'plan-date', 'plan-amount') }],
    assumptions: [
      { key: 'returns', link: t('planBar.links.returns'), result: t('planBar.links.realReturn', { rate: formatDecimal(real) }), fields: pick('plan-rate', 'plan-inflation') },
      { key: 'fees', fields: pick('sim-frais') },
    ],
    portfolio: [{ key: 'portfolio', fields: pick('plan-source') }],
    savings: [
      { key: 'savings', fields: pick('cible-monthlyEnd', 'sim-hausse', 'sim-pret') },
      { key: 'early', link: t('planBar.links.early'), fields: pick('cible-withdrawal', 'cible-withdrawalStart', 'cible-withdrawalGrowth') },
    ],
    lifestyle: [
      {
        key: 'fire',
        link: t('planBar.links.fire'),
        result: spending > 0 && withdrawalRate > 0 ? t('planBar.links.fireNumber', { amount: formatAmount((spending * 100) / withdrawalRate) }) : '',
        fields: pick('fire-depenses', 'plan-withdrawalRate'),
      },
      { key: 'duration', fields: pick('sim-duree') },
    ],
    you: [
      { key: 'retirement', link: t('planBar.links.retirement'), result: birth ? t('planBar.links.retirementYear', { year: birth + age }) : '', fields: pick('fire-naissance', 'fire-retraite', 'fire-pension') },
      { key: 'partTime', fields: pick('fire-temps-partiel') },
    ],
  }
  return PLAN_GROUPS.map((key) => ({ key, blocks: layout[key] }))
})
</script>
