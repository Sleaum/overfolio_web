<!--
  Sous un anneau de Plan > Allocation (views/AllocationTargetPage.vue) : patrimoine financier (l'anneau, ce que la cible
  répartit), patrimoine d'usage (hors cible) et total, pour aujourd'hui ou pour l'année visée (wealthSides de
  lib/target.js). Props : `sides` ({ financial, usage, total }), `when` (« Aujourd'hui », « Cible 2060 »),
  `usageHint` (sous « Patrimoine d'usage »).
-->
<template>
  <dl :aria-label="t('targetPage.compare.sides.label', { when })" class="mx-auto mt-2 w-full max-w-sm text-sm" data-testid="target-sides">
    <div class="flex items-baseline justify-between gap-4 py-1.5">
      <dt class="text-ink">
        {{ t('usageWealth.financial') }}
        <span class="block text-xs text-ink-3">{{ t('targetPage.compare.sides.financialHint') }}</span>
      </dt>
      <dd class="whitespace-nowrap tabular-nums text-ink">{{ formatAmount(sides.financial) }}</dd>
    </div>
    <div class="flex items-baseline justify-between gap-4 py-1.5">
      <dt class="text-ink">
        {{ t('usageWealth.usage') }}
        <span class="block text-xs text-ink-3">{{ usageHint }}</span>
      </dt>
      <dd class="whitespace-nowrap tabular-nums text-ink">{{ formatAmount(sides.usage) }}</dd>
    </div>
    <div class="flex items-baseline justify-between gap-4 border-t border-line-strong py-2 font-semibold text-ink">
      <dt>{{ t('usageWealth.total') }}</dt>
      <dd class="whitespace-nowrap tabular-nums">{{ formatAmount(sides.total) }}</dd>
    </div>
  </dl>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { formatAmount } from '../lib/format.js'

defineProps({
  sides: { type: Object, required: true },
  when: { type: String, required: true },
  usageHint: { type: String, required: true },
})

const { t } = useI18n()
</script>
