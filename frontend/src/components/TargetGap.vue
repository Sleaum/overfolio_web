<!--
  Snapshot : écart entre ta répartition d'aujourd'hui et ta cible de Models > Target (lib/modelTarget.js, sur le
  profil), et ce qu'il faudrait déplacer aujourd'hui pour la rejoindre (gapToday de lib/target.js). Brut ou net selon le
  bouton Brut / Net, comme l'anneau et la page Target ; sans le patrimoine d'usage (résidence, voiture… :
  lib/usageWealth.js), comme Target. Sans cible complète (100 %), une phrase renvoie vers Target.
-->
<template>
  <section aria-labelledby="titre-cible" class="rounded-xl border border-line bg-paper shadow-soft" data-testid="snapshot-target">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-cible" class="text-h3 text-ink">{{ t('snapshotPage.target.title') }}</h2>
      <p class="mt-1 text-sm text-ink-2">{{ lead }}</p>
      <p v-if="usageExcluded.length" class="mt-1 text-sm text-ink-3" data-testid="snapshot-target-usage">
        {{ t('usageWealth.excluded', { subtypes: usageExcluded.join(', ') }) }}
      </p>
    </div>

    <!-- Pas de cible, ou une cible qui ne fait pas 100 % -->
    <p v-if="!gap" class="px-4 py-5 text-ink-2 sm:px-6">
      {{ missing }}
      <router-link to="/models/target" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">
        {{ MENU_NAMES.target }}</router-link
      >
    </p>

    <template v-else>
      <p class="px-4 pt-5 text-ink sm:px-6" data-testid="snapshot-target-move">
        <template v-if="gap.reached">{{ t('snapshotPage.target.reached', { points: formatDecimal(TOLERANCE) }) }}</template>
        <i18n-t v-else keypath="snapshotPage.target.toMove" tag="span" scope="global">
          <template #amount><span class="font-bold tabular-nums">{{ formatAmount(gap.toMove) }}</span></template>
          <template #share>{{ percent(gap.toMove / gap.total) }}</template>
        </i18n-t>
      </p>
      <ul class="divide-y divide-line px-4 py-2 sm:px-6" :aria-label="t('snapshotPage.target.a11y')">
        <li
          v-for="row in rows"
          :key="row.key"
          class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 py-2.5 sm:grid-cols-[minmax(0,1fr)_auto_6rem_7rem]"
        >
          <span class="flex min-w-0 items-center gap-2 text-ink">
            <span class="h-2.5 w-2.5 shrink-0 rounded-sm" :style="{ backgroundColor: seriesColor(row.color) }" aria-hidden="true"></span>
            <span class="min-w-0 break-words">{{ row.label }}</span>
          </span>
          <span class="col-start-1 text-sm tabular-nums text-ink-2 sm:col-start-auto sm:whitespace-nowrap sm:text-right">
            {{ t('snapshotPage.target.shares', { today: formatDecimal(round(row.today)), target: formatDecimal(round(row.target)) }) }}
          </span>
          <span
            class="col-start-2 row-start-1 text-right tabular-nums sm:col-start-auto sm:row-start-auto"
            :class="Math.abs(row.gap) <= TOLERANCE ? 'text-ink-3' : 'font-semibold text-ink'"
          >
            {{ formatPoints(row.gap) }}
          </span>
          <span
            class="col-start-2 text-right text-sm tabular-nums sm:col-start-auto sm:text-base"
            :class="Math.abs(row.gap) <= TOLERANCE ? 'text-ink-3' : row.move < 0 ? 'text-danger' : 'text-ink'"
          >
            {{ formatAmountChange(row.move) }}
          </span>
        </li>
      </ul>
      <p class="border-t border-line px-4 py-3 text-xs text-ink-3 sm:px-6">
        {{ t('snapshotPage.target.hint', { year: target.year }) }}
        <router-link to="/models/target" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">
          {{ MENU_NAMES.target }}</router-link
        >
      </p>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { MENU_NAMES } from '../i18n/menu.js'
import { amountMode } from '../lib/amounts.js'
import { formatAmount, formatAmountChange, formatDecimal, percent } from '../lib/format.js'
import { targetView } from '../lib/modelTarget.js'
import { splitUsage, usageSubtypes, withoutUsage } from '../lib/usageWealth.js'
import { TOLERANCE, categoryColors, categoryLabel, currentAmounts, formatPoints, gapToday, targetSum } from '../lib/target.js'
import { seriesColor } from '../lib/palette.js'

const { t } = useI18n()

const props = defineProps({
  portfolio: { type: Object, required: true }, // table portfolio, déjà lue par la page
})

// Année de ton objectif (lib/goal.js), comme Target
const target = computed(() => targetView.value)
const basis = computed(() => target.value.basis)
const shares = computed(() => target.value[basis.value] ?? {})
const sum = computed(() => Math.round(targetSum(shares.value) * 100) / 100)

// Sans le patrimoine d'usage (résidence, voiture… : lib/usageWealth.js), comme Target
const current = computed(() => currentAmounts(withoutUsage(props.portfolio, usageSubtypes.value), basis.value, amountMode.value))
const usageExcluded = computed(() => splitUsage(props.portfolio, usageSubtypes.value, amountMode.value)?.subtypes ?? [])
const gap = computed(() => (current.value && Math.abs(sum.value - 100) < 0.01 ? gapToday(current.value, shares.value) : null))

const rows = computed(() => {
  if (!gap.value) return []
  const colors = categoryColors(gap.value.rows.map((row) => row.key), basis.value)
  return gap.value.rows.map((row) => ({ ...row, label: categoryLabel(row.key, basis.value, current.value.names), color: colors[row.key] }))
})

const round = (value) => Math.round(value * 10) / 10

const lead = computed(() =>
  t('snapshotPage.target.lead', {
    by: t(`snapshotPage.target.by.${basis.value}`),
    mode: t(`snapshotPage.target.modes.${amountMode.value === 'net' ? 'net' : 'gross'}`),
  }),
)
// Sans cible : rien de réglé, ou une cible qui ne fait pas 100 %
const missing = computed(() =>
  sum.value > 0 ? t('snapshotPage.target.incomplete', { sum: formatDecimal(sum.value) }) : t('snapshotPage.target.none'),
)
</script>
