<!--
  Page Taxes : ce que tu saisis pour l'année de revenus choisie (lib/taxSettings.js) : pays (France seulement), seul ou en
  couple, parts, salaires et pensions, puis ce qui est déjà payé. Chaque champ porte la case de la déclaration et dit où
  trouver le montant. Gardé sur le profil, une saisie par année.
-->
<template>
  <section aria-labelledby="titre-impot-saisie" class="rounded-xl border border-line bg-paper shadow-soft" data-testid="tax-form">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-impot-saisie" class="text-h3 text-ink">{{ t('taxes.form.title', { year }) }}</h2>
      <p class="mt-1 text-sm text-ink-2">{{ t('taxes.form.lead') }}</p>
      <p class="mt-1 text-sm text-ink-2">{{ t(recent ? 'taxes.form.payslip' : 'taxes.form.notice', { year, next: Number(year) + 1 }) }}</p>
    </div>
    <div class="space-y-6 p-4 sm:p-6">
      <div class="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label for="impot-pays" class="block text-sm font-medium text-ink">{{ t('taxes.form.country') }}</label>
          <AppSelect id="impot-pays" :model-value="taxSettings.country" display="block" class="mt-1.5">
            <option v-for="code in TAX_COUNTRIES" :key="code" :value="code">{{ countryName(code) }}</option>
          </AppSelect>
          <p class="mt-1 text-sm text-ink-3">{{ t('taxes.form.countryHint') }}</p>
        </div>
        <div>
          <p class="text-sm font-medium text-ink">{{ t('taxes.form.situation') }}</p>
          <SegmentedControl class="mt-1.5" :model-value="situation" :options="SITUATIONS" :label="t('taxes.form.situation')" data-testid="tax-situation" @update:model-value="setSituation" />
          <details class="mt-1 text-sm" data-pdf-ignore>
            <summary class="cursor-pointer font-medium text-accent hover:text-accent-hover">{{ t('taxes.form.where') }}</summary>
            <p class="mt-1 text-ink-2">{{ t('taxes.help.situation') }}</p>
          </details>
        </div>
        <div>
          <label for="impot-parts" class="block text-sm font-medium text-ink">{{ t('taxes.form.parts') }}</label>
          <input
            id="impot-parts"
            type="number"
            inputmode="decimal"
            :min="baseParts(couple)"
            :max="PARTS.max"
            :step="PARTS.step"
            :value="parts"
            :aria-invalid="badParts || undefined"
            class="mt-1.5 w-full rounded-lg border border-line-strong bg-paper px-3 py-2 text-right tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            data-testid="tax-parts"
            @change="setParts"
          />
          <p v-if="badParts" class="mt-1 text-sm text-danger">{{ t('taxes.form.badParts', { min: formatNumber(baseParts(couple)) }) }}</p>
          <details class="mt-1 text-sm" data-pdf-ignore>
            <summary class="cursor-pointer font-medium text-accent hover:text-accent-hover">{{ t('taxes.form.where') }}</summary>
            <p class="mt-1 text-ink-2">{{ t('taxes.help.parts') }}</p>
          </details>
        </div>
      </div>

      <div v-for="group in GROUPS" :key="group" class="border-t border-line pt-5">
        <h3 class="text-sm font-semibold text-ink">{{ t(`taxes.groups.${group}`) }}</h3>
        <div class="mt-3 grid gap-x-6 gap-y-5 sm:grid-cols-2">
          <TaxField
            v-for="field in fieldsOf(group)"
            :id="`impot-${field.key}`"
            :key="`${year}-${field.key}`"
            :label="t(`taxes.fields.${field.key}`)"
            :code="field.code"
            :help="t(`taxes.help.${field.key}`)"
            :model-value="entry[field.key] ?? null"
            @update:model-value="updateTaxYear(year, { [field.key]: $event })"
          />
        </div>
      </div>
      <p v-if="taxError" class="text-sm text-danger" role="alert">{{ taxError }}</p>
      <p v-else class="text-sm text-ink-3">{{ t('taxes.form.saved') }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppSelect from '../ui/AppSelect.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import TaxField from './TaxField.vue'
import { countryName, formatNumber } from '../../lib/format.js'
import { PARTS, TAX_FIELDS, taxError, taxSettings, updateTaxYear } from '../../lib/taxSettings.js'
import { TAX_COUNTRIES, baseParts } from '../../lib/taxes/rules.js'

const props = defineProps({
  year: { type: String, required: true },
  recent: { type: Boolean, default: false }, // déclaration pas encore ouverte : la fiche de paie de décembre
})
const { t } = useI18n()

const GROUPS = ['income', 'paid']
const SITUATIONS = computed(() => ['single', 'couple'].map((value) => ({ value, label: t(`taxes.form.${value}`) })))
const entry = computed(() => taxSettings.value.years[props.year] ?? {})
const situation = computed(() => entry.value.situation ?? 'single')
const couple = computed(() => situation.value === 'couple')
const parts = computed(() => entry.value.parts ?? baseParts(couple.value))
const fieldsOf = (group) => TAX_FIELDS.filter((field) => field.group === group && (couple.value || !field.couple))

const badParts = ref(false)
watch([() => props.year, situation], () => {
  badParts.value = false
})
/** Changer de situation garde les enfants : une part de plus ou de moins pour le conjoint. */
function setSituation(value) {
  if (value === situation.value) return
  const isCouple = value === 'couple'
  const extra = Math.max(0, parts.value - baseParts(couple.value))
  updateTaxYear(props.year, { situation: value, parts: Math.min(PARTS.max, baseParts(isCouple) + extra) })
}
function setParts(event) {
  const value = event.target.valueAsNumber
  badParts.value = !(value >= baseParts(couple.value) && value <= PARTS.max && Number.isInteger(value * 4))
  if (!badParts.value) updateTaxYear(props.year, { parts: value })
}
</script>
