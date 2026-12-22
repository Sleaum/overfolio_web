<!--
  Les huit champs de ton plan, dans le bandeau (PlanBar.vue). `mode` : 'plan' (chaque changement est gardé sur ton compte
  et vaut partout) ou 'trial' (il ne vaut que pour la page). Montant, date et versement : celui que tu laisses vide est
  calculé avec les deux autres (lib/plan.js). Sous chaque champ, d'où vient sa valeur. Montants en monnaie d'aujourd'hui.
-->
<template>
  <div class="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
    <div v-for="field in fields" :key="field.key">
      <label :for="`plan-${field.key}`" class="block text-sm font-medium text-ink">{{ field.label }}</label>
      <div class="relative mt-1">
        <input
          :id="`plan-${field.key}`"
          :key="`${field.key}-${field.value}`"
          :type="field.type"
          :min="field.min"
          :max="field.max"
          :step="field.step"
          :value="field.value"
          :placeholder="field.placeholder"
          :inputmode="field.type === 'number' ? 'decimal' : undefined"
          class="w-full rounded-lg border border-line-strong bg-paper px-3 py-2 tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          :class="field.unit ? 'pr-24' : ''"
          :aria-describedby="`plan-${field.key}-aide`"
          @change="change(field, $event.target.value)"
        />
        <span v-if="field.unit" class="pointer-events-none absolute right-9 top-1/2 -translate-y-1/2 text-sm text-ink-3" aria-hidden="true">{{ field.unit }}</span>
      </div>
      <p :id="`plan-${field.key}-aide`" class="mt-1 text-xs text-ink-3">{{ field.hint }}</p>
      <button
        v-for="action in field.actions"
        :key="action.key"
        type="button"
        class="mr-3 mt-1 text-xs font-semibold text-accent underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        :data-testid="`plan-${field.key}-${action.key}`"
        @click="action.run"
      >
        {{ action.label }}
      </button>
    </div>
    <div>
      <label for="plan-source" class="block text-sm font-medium text-ink">{{ t('testedPortfolio.source.label') }}</label>
      <AppSelect id="plan-source" :model-value="plan.source" display="block" class="mt-1" aria-describedby="plan-source-aide" @update:model-value="put('source', $event === 'today' ? null : $event)">
        <optgroup :label="t('testedPortfolio.source.mine')">
          <option value="today">{{ t('testedPortfolio.source.today') }}</option>
          <option value="target">{{ t('testedPortfolio.source.target') }}</option>
        </optgroup>
        <optgroup :label="t('testedPortfolio.source.models')">
          <option v-for="model in MODEL_CHOICES" :key="model.key" :value="`model:${model.key}`">{{ model.name }}</option>
        </optgroup>
      </AppSelect>
      <p id="plan-source-aide" class="mt-1 text-xs text-ink-3">{{ sourceHint }}</p>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppSelect from '../ui/AppSelect.vue'
import { usePlan } from '../../composables/usePlan.js'
import { MODEL_CHOICES } from '../../lib/backtest.js'
import { currencyLabel, formatAmount, formatDecimal, formatMonthYear } from '../../lib/format.js'
import { GOAL_LIMITS } from '../../lib/goal.js'
import { PLAN_DEFAULTS, parsePlanNumber } from '../../lib/plan.js'

const props = defineProps({
  mode: { type: String, required: true, validator: (value) => ['plan', 'trial'].includes(value) },
})

const { t } = useI18n()
const { base, current, sheet, set, setTrial, followSheet } = usePlan()

const plan = computed(() => (props.mode === 'trial' ? current.value : base.value))
const put = (key, value) => (props.mode === 'trial' ? setTrial(key, value) : set(key, value))

const thisYear = Number(new Date().toISOString().slice(0, 4))

function change(field, raw) {
  // Une année à moitié tapée (« 0020 ») ou une date passée : on attend la suite
  if (field.key === 'date') {
    if (raw === '' || raw > sheet.value.from) put('date', raw || null)
  }
  else put(field.key, parsePlanNumber(field.key, raw, field.round))
}

const solvedHint = (key) => {
  if (key !== 'date') return t(`planBar.hints.${key}Solved`)
  return plan.value.unreachable ? t('planBar.hints.dateNever') : t('planBar.hints.dateSolved', { date: formatMonthYear(plan.value.date) })
}

const hintOf = (key) => {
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
  if (proposed !== null && plan.value.origin[key] !== 'sheet' && props.mode === 'plan') {
    out.push({ key: 'sheet', label: t(`planBar.follow.${key}`, { amount: formatAmount(proposed) }), run: () => followSheet(key) })
  }
  return out
}

// Un champ laissé vide montre en gris la valeur utilisée : calculée, lue dans ta feuille ou par défaut
const own = (key) => (plan.value.origin[key] === 'mine' ? plan.value[key] : '')
const fields = computed(() => {
  const money = currencyLabel()
  const percent = t('targetPage.settings.ratePerYear')
  const number = (key, label, { step, round = step, unit = '' }) => ({
    key,
    label,
    type: 'number',
    min: GOAL_LIMITS[key].min,
    max: GOAL_LIMITS[key].max,
    step,
    round,
    unit,
    value: own(key),
    placeholder: String(plan.value[key]),
    hint: hintOf(key),
    actions: actionsOf(key),
  })
  return [
    number('amount', t('planBar.fields.amount', { currency: money }), { step: 1000, round: 1 }),
    { key: 'date', label: t('planBar.fields.date'), type: 'date', min: `${thisYear}-01-01`, max: '2150-12-31', value: own('date'), hint: hintOf('date'), actions: actionsOf('date') },
    number('monthly', t('planBar.fields.monthly', { currency: money }), { step: 50, round: 1 }),
    number('rate', t('planBar.fields.rate'), { step: 0.1, unit: percent }),
    number('inflation', t('planBar.fields.inflation'), { step: 0.1, unit: percent }),
    number('withdrawalRate', t('planBar.fields.withdrawalRate'), { step: 0.1, unit: percent }),
    number('start', t('planBar.fields.start', { currency: money }), { step: 1000, round: 1 }),
  ]
})

const sourceHint = computed(() => {
  if (plan.value.source === 'today') return t('testedPortfolio.source.todayHint')
  return t(plan.value.source === 'target' ? 'testedPortfolio.source.targetHint' : 'testedPortfolio.source.modelHint')
})
</script>
