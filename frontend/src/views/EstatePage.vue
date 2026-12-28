<!--
  Plan > Estate (/plan/estate, PlanLayout.vue) : page à venir, un paragraphe dit à quoi elle servira. Dessous, une phrase
  donne l'année du décès estimé et le patrimoine financier prévu alors, ceux de Your plan (composables/usePlanFlows.js).
  Les calculs déjà écrits et testés (lib/estate*.js, lib/estate/countries) l'attendent, comme les réglages gardés sur le
  profil (estate).
-->
<template>
  <section class="max-w-3xl rounded-xl border border-line bg-paper p-5 shadow-soft sm:p-6" data-testid="estate-soon">
    <span class="rounded-full border border-accent px-2 py-0.5 text-xs font-semibold text-accent">{{ t('estateSoon.badge') }}</span>
    <p class="mt-4 text-ink-2">{{ t('estateSoon.text') }}</p>
    <p v-if="sentence" class="mt-4 font-semibold text-ink" data-testid="estate-estimate">{{ sentence }}</p>
    <p v-if="sentence" class="mt-1 text-sm text-ink-3">
      {{ t('estateSoon.source') }}
      <router-link to="/plan/your-plan" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.yourPlan }}</router-link>
    </p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePlan } from '../composables/usePlan.js'
import { usePlanFlows } from '../composables/usePlanFlows.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { fireSettings } from '../lib/fireSettings.js'
import { formatAmount } from '../lib/format.js'
import { exhaustion } from '../lib/lifePlan.js'
import { planUnit } from '../lib/plan.js'

const { t } = useI18n()
const { current } = usePlan()
const { lifePath, dates, need } = usePlanFlows()

/** L'estimation de Your plan ; vide sans patrimoine connu, et une invitation sans année de naissance ou sans dépenses. */
const sentence = computed(() => {
  if (current.value.origin.start === 'default') return ''
  const { birthYear } = fireSettings.value
  if (!birthYear) return t('estateSoon.noBirthYear')
  if (!(need.value > 0)) return t('estateSoon.noSpending')
  const year = dates.value.lastYear
  const age = year - birthYear
  const exhausted = exhaustion(lifePath.value)
  if (exhausted) return t('estateSoon.exhausted', { year, age, exhausted })
  return t('estateSoon.estimate', { year, age, amount: formatAmount(lifePath.value[lifePath.value.length - 1].total), unit: t(`lifePlan.unit.${planUnit.value}`) })
})
</script>
