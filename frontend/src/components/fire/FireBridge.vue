<!--
  Models > FIRE, « Le pont jusqu'à la retraite » (views/ModelsFirePage.vue) : avant l'âge de la retraite, ton capital
  paie toutes tes dépenses ; après, il ne complète que ce que ta pension ne couvre pas. La date à laquelle tu peux
  arrêter, comparée au seul nombre FIRE, et le détail (bridgePlan de lib/fire.js). La pension estimée est un réglage
  FIRE du profil (lib/fireSettings.js), sinon le montant de ta table des âges de départ (FirePensionAges.vue) à l'âge de
  la retraite ; sans pension ou sans année de naissance, une phrase la demande.
-->
<template>
  <section aria-labelledby="titre-pont" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="fire-bridge">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-pont" class="text-h3 text-ink">{{ t('fireBridge.title') }}</h2>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">
        {{ t('fireBridge.lead') }}
        <a href="https://www.info-retraite.fr" target="_blank" rel="noopener" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ t('fireBridge.link') }}</a>
      </p>
    </div>
    <p v-if="!plan" class="p-4 text-sm text-ink-2 sm:p-6">{{ birthYear ? t('fireBridge.needPension') : t('fireBridge.needBoth') }}</p>
    <div v-else class="grid gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div>
        <p class="text-sm text-ink-2">{{ t('fireBridge.stopLabel') }}</p>
        <p class="mt-1 text-2xl font-bold text-ink" data-testid="fire-bridge-date">{{ stopText }}</p>
        <p v-if="plan.gain !== null && plan.gain > 0" class="mt-1 font-semibold text-success">{{ t('fireBridge.gain', { duration: duration(plan.gain) }) }}</p>
        <p v-else-if="plan.gain !== null" class="mt-1 text-sm text-ink-3">{{ t('fireBridge.noGain') }}</p>
      </div>
      <dl class="grid gap-3 text-sm">
        <div class="rounded-lg bg-wash p-3">
          <dt class="font-semibold text-ink">{{ t('fireBridge.after.title', { age: pensionAge }) }}</dt>
          <dd class="mt-1 text-ink-2">
            {{ t('fireBridge.after.text', { pension: formatAmount(plan.pension), share: percent(plan.share), rest: formatAmount(plan.rest), after: formatAmount(plan.after) }) }}
          </dd>
        </div>
        <div v-if="plan.bridgeYears !== null" class="rounded-lg bg-wash p-3">
          <dt class="font-semibold text-ink">{{ t('fireBridge.bridge.title') }}</dt>
          <dd class="mt-1 text-ink-2">
            {{ plan.bridgeYears > 0 ? t('fireBridge.bridge.text', { years: formatDecimal(plan.bridgeYears), cost: formatAmount(plan.bridgeCost) }) : t('fireBridge.bridge.none', { age: pensionAge }) }}
          </dd>
        </div>
        <div class="rounded-lg bg-wash p-3">
          <dt class="font-semibold text-ink">{{ t('fireBridge.now.title') }}</dt>
          <dd class="mt-1 text-ink-2">{{ t('fireBridge.now.text', { need: formatAmount(plan.needNow), number: formatAmount(number) }) }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { bridgePlan, fireNumber } from '../../lib/fire.js'
import { fireSettings } from '../../lib/fireSettings.js'
import { formatAmount, formatDecimal, formatMonthKey, percent } from '../../lib/format.js'

const props = defineProps({
  financial: { type: Number, required: true }, // patrimoine financier net d'aujourd'hui
  expenses: { type: Number, required: true }, // dépenses annuelles
  monthly: { type: Number, required: true }, // épargne mensuelle
  rate: { type: Number, required: true }, // rendement moyen, % par an
  inflation: { type: Number, required: true }, // % par an
  withdrawalRate: { type: Number, required: true }, // %
  pensionAge: { type: Number, required: true },
  birthYear: { type: Number, default: null },
  today: { type: String, required: true }, // AAAA-MM-JJ
})

const { t } = useI18n()

const number = computed(() => fireNumber(props.expenses, props.withdrawalRate))
// Pension : celle de Tes hypothèses, sinon celle de ta table des âges de départ (FirePensionAges) à l'âge de la retraite
const pension = computed(() => fireSettings.value.pension ?? fireSettings.value.pensions?.[String(props.pensionAge)] ?? null)
const plan = computed(() => bridgePlan({ ...props, pension: pension.value }))

/** « 14 ans et 3 mois », « 8 mois », « 3 ans » (mêmes textes que la page). */
function duration(months) {
  const years = Math.floor(months / 12)
  const rest = months % 12
  const y = t('firePage.durationYears', { n: years }, years)
  const m = t('firePage.durationMonths', { n: rest }, rest)
  if (!years) return m
  if (!rest) return y
  return t('firePage.durationJoin', { years: y, months: m })
}

const stopText = computed(() => {
  const p = plan.value
  if (p.months === 0) return t('fireBridge.now.already')
  if (p.months === null) return t('firePage.never')
  return t('fireBridge.stop', { date: formatMonthKey(p.date), age: Math.floor(p.age) })
})
</script>
