<!--
  Snapshot, en tête du bloc « Ton patrimoine » : patrimoine financier et patrimoine d'usage (résidence, voiture…), leur
  montant et leur part du total, avec une barre (lib/usageRings.js), brut ou net selon le bouton. Le détail (un anneau
  pour chacun) est plus bas dans le bloc (UsageSplit.vue) ; le choix des sous-types d'usage, sous le menu de Charts
  (UsageMenuSettings.vue, ancre #patrimoine-usage, que le lien ouvre).
-->
<template>
  <div v-if="data" class="border-b border-line px-4 py-4 sm:px-6" data-testid="usage-summary">
    <dl class="grid gap-4 sm:grid-cols-2">
      <div v-for="part in parts" :key="part.key">
        <dt class="flex items-center gap-2 text-sm font-semibold text-ink-2">
          <span class="h-2.5 w-2.5 shrink-0 rounded-sm" :class="part.swatch" aria-hidden="true"></span>
          {{ part.label }}
        </dt>
        <dd class="mt-0.5 text-2xl font-bold tabular-nums text-ink">{{ formatAmount(part.amount) }}</dd>
        <dd class="text-sm text-ink-3">{{ part.hint }}</dd>
      </div>
    </dl>
    <!-- Barre : la part de chacun dans le total (pas de part quand un montant net est négatif) -->
    <div
      v-if="data.shares"
      class="mt-3 flex h-2.5 overflow-hidden rounded-full bg-wash"
      role="img"
      :aria-label="t('usageWealth.barLabel', { financial: percent(data.shares.financial), usage: percent(data.shares.usage) })"
    >
      <div class="h-full bg-accent" :style="{ width: `${(data.shares.financial * 100).toFixed(2)}%` }"></div>
      <div class="h-full bg-usage" :style="{ width: `${(data.shares.usage * 100).toFixed(2)}%` }"></div>
    </div>
    <p class="mt-2 text-sm text-ink-2">
      {{ t('usageWealth.summaryLead') }}
      <router-link :to="{ hash: '#patrimoine-usage' }" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">
        {{ t('usageWealth.summaryLink') }}
      </router-link>
    </p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatAmount, percent } from '../lib/format.js'
import { usageRings } from '../lib/usageRings.js'
import { usageSubtypes } from '../lib/usageWealth.js'

const props = defineProps({
  portfolio: { type: Object, required: true },
  mode: { type: String, default: 'net' },
})

const { t } = useI18n()

const data = computed(() => usageRings(props.portfolio, usageSubtypes.value, props.mode))

const parts = computed(() => {
  const d = data.value
  if (!d) return []
  const share = (value) => (d.shares ? t('usageWealth.share', { pct: percent(value) }) : '')
  return [
    { key: 'financial', label: t('usageWealth.financial'), amount: d.financial, swatch: 'bg-accent', hint: share(d.shares?.financial) || t('usageWealth.financialHint') },
    {
      key: 'usage',
      label: t('usageWealth.usage'),
      amount: d.usage,
      swatch: 'bg-usage',
      hint: d.subtypes.length ? [share(d.shares?.usage), d.subtypes.join(', ')].filter(Boolean).join(' · ') : t('usageWealth.noneChosen'),
    },
  ]
})
</script>
