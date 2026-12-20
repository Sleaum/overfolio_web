<!--
  Models > Estate, « Ta famille » (views/ModelsEstatePage.vue) : ta situation, la part du patrimoine qui t'appartient,
  ton conjoint ou partenaire, tes enfants (année de naissance, enfant commun, situation de handicap), la donation au
  dernier vivant et l'option de ton conjoint, ou le testament en faveur de ton partenaire de PACS, et tes petits-enfants
  (pour les donations ; retirer quelqu'un retire ses donations : removeBeneficiary). Gardés sur ton compte
  (profil estate, lib/estateSettings.js). Les options du conjoint viennent de spouseOptions (lib/estate.js).
-->
<template>
  <section aria-labelledby="titre-famille" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="estate-family">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-famille" class="text-h3 text-ink">{{ t('estatePage.family.title') }}</h2>
      <p class="mt-1 text-sm text-ink-3">{{ t('estatePage.family.lead') }}</p>
    </div>
    <div class="grid gap-x-6 gap-y-5 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
      <div>
        <p class="text-sm text-ink-2">{{ t('estatePage.family.status') }}</p>
        <SegmentedControl class="mt-1" :model-value="status" :options="statusOptions" :label="t('estatePage.family.status')" @update:model-value="setStatus" />
      </div>
      <div>
        <label for="estate-part" class="block text-sm text-ink-2">{{ t('estatePage.family.share') }}</label>
        <div class="relative mt-1">
          <input
            id="estate-part"
            type="number"
            min="0"
            max="100"
            step="1"
            :value="settings.share ?? ''"
            placeholder="100"
            :class="[INPUT, 'w-full pr-10']"
            aria-describedby="estate-part-aide"
            @change="setNumber('share', $event.target.value, 0, 100, 0.1)"
          />
          <span class="pointer-events-none absolute right-9 top-1/2 -translate-y-1/2 text-sm text-ink-3" aria-hidden="true">%</span>
        </div>
        <p id="estate-part-aide" class="mt-1 text-xs text-ink-3">{{ t('estatePage.family.shareHint') }}</p>
      </div>
      <div v-if="status !== 'single'">
        <label for="estate-conjoint" class="block text-sm text-ink-2">{{ t(`estatePage.family.spouseBirthYear.${status}`) }}</label>
        <input
          id="estate-conjoint"
          type="number"
          min="1900"
          :max="thisYear"
          step="1"
          :value="settings.spouseBirthYear ?? ''"
          :class="[INPUT, 'mt-1 w-full']"
          aria-describedby="estate-conjoint-aide"
          @change="setNumber('spouseBirthYear', $event.target.value, 1900, thisYear, 1)"
        />
        <p id="estate-conjoint-aide" class="mt-1 text-xs text-ink-3">{{ t('estatePage.family.spouseBirthYearHint') }}</p>
      </div>
    </div>

    <!-- Tes enfants -->
    <fieldset class="border-t border-line p-4 sm:p-6" data-testid="estate-children">
      <legend class="sr-only">{{ t('estatePage.family.children') }}</legend>
      <p class="text-sm font-semibold text-ink" aria-hidden="true">{{ t('estatePage.family.children') }}</p>
      <p v-if="!children.length" class="mt-1 text-sm text-ink-3">{{ t('estatePage.family.noChildren') }}</p>
      <ul v-else class="mt-3 space-y-3">
        <li v-for="(child, index) in children" :key="index" class="flex flex-wrap items-center gap-x-5 gap-y-2" :data-testid="`estate-child-${index}`">
          <label :for="`estate-enfant-${index}`" class="w-20 shrink-0 text-sm text-ink-2">{{ t('estatePage.family.child', { n: index + 1 }) }}</label>
          <input
            :id="`estate-enfant-${index}`"
            type="number"
            min="1900"
            :max="thisYear"
            step="1"
            :value="child.birthYear ?? ''"
            :placeholder="t('estatePage.family.birthYear')"
            :aria-label="t('estatePage.family.childBirthYear', { n: index + 1 })"
            :class="[INPUT, 'w-32']"
            @change="setChild(index, { birthYear: parseNumber($event.target.value, 1900, thisYear, 1) })"
          />
          <label v-if="status !== 'single'" class="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input type="checkbox" class="h-4 w-4 accent-accent" :checked="child.common !== false" @change="setChild(index, { common: $event.target.checked ? null : false })" />
            {{ t('estatePage.family.common') }}
          </label>
          <label class="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input type="checkbox" class="h-4 w-4 accent-accent" :checked="Boolean(child.disabled)" @change="setChild(index, { disabled: $event.target.checked || null })" />
            {{ t('estatePage.family.disabled') }}
          </label>
          <AppButton variant="secondary" size="sm" :aria-label="t('estatePage.family.removeChild', { n: index + 1 })" @click="removeChild(index)">{{ t('estatePage.family.remove') }}</AppButton>
        </li>
      </ul>
      <AppButton class="mt-3" variant="secondary" size="sm" :disabled="children.length >= MAX_CHILDREN" data-testid="estate-add-child" @click="addChild">{{ t('estatePage.family.addChild') }}</AppButton>
    </fieldset>

    <!-- Tes petits-enfants (pour les donations) -->
    <fieldset class="border-t border-line p-4 sm:p-6" data-testid="estate-grandchildren">
      <legend class="sr-only">{{ t('estatePage.family.grandchildren') }}</legend>
      <p class="text-sm font-semibold text-ink" aria-hidden="true">{{ t('estatePage.family.grandchildren') }}</p>
      <p class="mt-1 text-sm text-ink-3">{{ t('estatePage.family.grandchildrenHint') }}</p>
      <ul v-if="grandchildren.length" class="mt-3 flex flex-wrap gap-x-6 gap-y-3">
        <li v-for="(grandchild, index) in grandchildren" :key="index" class="flex items-center gap-3">
          <label :for="`estate-petit-enfant-${index}`" class="text-sm text-ink-2">{{ t('estatePage.family.grandchild', { n: index + 1 }) }}</label>
          <input
            :id="`estate-petit-enfant-${index}`"
            type="number"
            min="1900"
            :max="thisYear"
            step="1"
            :value="grandchild.birthYear ?? ''"
            :placeholder="t('estatePage.family.birthYear')"
            :class="[INPUT, 'w-28']"
            @change="setGrandchild(index, parseNumber($event.target.value, 1900, thisYear, 1))"
          />
          <AppButton variant="secondary" size="sm" :aria-label="t('estatePage.family.removeGrandchild', { n: index + 1 })" @click="removeGrandchild(index)">{{ t('estatePage.family.remove') }}</AppButton>
        </li>
      </ul>
      <AppButton class="mt-3" variant="secondary" size="sm" :disabled="grandchildren.length >= MAX_GRANDCHILDREN" @click="addGrandchild">{{ t('estatePage.family.addGrandchild') }}</AppButton>
    </fieldset>

    <!-- Conjoint : donation au dernier vivant et option ; partenaire de PACS : testament -->
    <div v-if="status === 'married' && children.length" class="grid gap-x-6 gap-y-4 border-t border-line p-4 sm:grid-cols-2 sm:p-6">
      <label class="inline-flex cursor-pointer items-start gap-2 text-sm text-ink">
        <input type="checkbox" class="mt-0.5 h-4 w-4 accent-accent" :checked="Boolean(settings.lastSurvivor)" data-testid="estate-last-survivor" @change="setLastSurvivor($event.target.checked)" />
        <span>
          {{ t('estatePage.family.lastSurvivor') }}
          <span class="mt-0.5 block text-xs text-ink-3">{{ t('estatePage.family.lastSurvivorHint') }}</span>
        </span>
      </label>
      <div>
        <label for="estate-option" class="block text-sm text-ink-2">{{ t('estatePage.family.option') }}</label>
        <AppSelect id="estate-option" class="mt-1" display="block" :model-value="option" data-testid="estate-option" @update:model-value="(value) => update({ spouseOption: value })">
          <option v-for="choice in choices" :key="choice" :value="choice">{{ t(`estatePage.options.${choice}`) }}</option>
        </AppSelect>
        <p class="mt-1 text-xs text-ink-3">{{ choices.length === 1 ? t('estatePage.family.optionOnlyQuarter') : t('estatePage.family.optionHint') }}</p>
      </div>
    </div>
    <div v-else-if="status === 'pacs'" class="border-t border-line p-4 sm:p-6">
      <label class="inline-flex cursor-pointer items-start gap-2 text-sm text-ink">
        <input type="checkbox" class="mt-0.5 h-4 w-4 accent-accent" :checked="Boolean(settings.will)" data-testid="estate-will" @change="update({ will: $event.target.checked || null })" />
        <span>
          {{ t('estatePage.family.will') }}
          <span class="mt-0.5 block text-xs text-ink-3">{{ t('estatePage.family.willHint') }}</span>
        </span>
      </label>
    </div>
    <p v-if="estateError" class="px-4 pb-4 text-sm text-danger sm:px-6">{{ t('estatePage.saveError', { message: estateError }) }}</p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../ui/AppButton.vue'
import AppSelect from '../ui/AppSelect.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import { MAX_CHILDREN, STATUSES, spouseOptions } from '../../lib/estate.js'
import { MAX_GRANDCHILDREN, removeBeneficiary } from '../../lib/estateGifts.js'
import { estateError, estateSettings, updateEstate } from '../../lib/estateSettings.js'

const { t } = useI18n()

const INPUT = 'rounded-lg border border-line-strong bg-paper px-3 py-2 tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const thisYear = new Date().getFullYear()

const settings = computed(() => estateSettings.value)
const status = computed(() => settings.value.status ?? 'single')
const children = computed(() => settings.value.children ?? [])
const statusOptions = computed(() => STATUSES.map((value) => ({ value, label: t(`estatePage.status.${value}`) })))
const choices = computed(() => spouseOptions({ status: status.value, children: children.value, lastSurvivor: Boolean(settings.value.lastSurvivor) }))
const option = computed(() => (choices.value.includes(settings.value.spouseOption) ? settings.value.spouseOption : choices.value[0]))

const update = (patch) => updateEstate(patch)

/** Champ vide -> null ; sinon le nombre, arrondi au pas et borné. */
function parseNumber(raw, min, max, step) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  if (text === '' || !Number.isFinite(value)) return null
  return Math.min(max, Math.max(min, Math.round(value / step) * step))
}
const setNumber = (key, raw, min, max, step) => update({ [key]: parseNumber(raw, min, max, step) })

// Célibataire : ni conjoint, ni donation au dernier vivant, ni testament (gardés tant qu'on ne change pas)
const setStatus = (value) => update({ status: value === 'single' ? null : value })
const setLastSurvivor = (on) => update({ lastSurvivor: on || null, spouseOption: null })

/** Change un enfant ; une valeur null retire la clé (enfant commun par défaut, sans handicap). */
function setChild(index, patch) {
  const next = children.value.map((child, i) => {
    if (i !== index) return child
    const merged = { ...child, ...patch }
    for (const key of Object.keys(merged)) if (merged[key] === null || merged[key] === undefined) delete merged[key]
    return merged
  })
  update({ children: next })
}
const addChild = () => update({ children: [...children.value, {}] })
// Retirer un enfant retire aussi ses donations, et renumérote celles des suivants
const removeChild = (index) =>
  update({ children: children.value.filter((_, i) => i !== index), gifts: nullIfEmpty(removeBeneficiary(settings.value.gifts, 'child', index)) })

const grandchildren = computed(() => settings.value.grandchildren ?? [])
const setGrandchild = (index, birthYear) =>
  update({ grandchildren: grandchildren.value.map((grandchild, i) => (i === index ? (birthYear === null ? {} : { birthYear }) : grandchild)) })
const addGrandchild = () => update({ grandchildren: [...grandchildren.value, {}] })
const removeGrandchild = (index) =>
  update({
    grandchildren: nullIfEmpty(grandchildren.value.filter((_, i) => i !== index)),
    gifts: nullIfEmpty(removeBeneficiary(settings.value.gifts, 'grandchild', index)),
  })
const nullIfEmpty = (list) => (list.length ? list : null)
</script>
