<!--
  Models > FIRE, « Dans quel ordre retirer » (views/ModelsFirePage.vue) : tes enveloppes de placement (portfolio, sans
  le patrimoine d'usage, montants nets) rangées dans l'ordre où puiser à ta date FIRE, d'abord là où les gains sont le
  moins imposés : assurance vie passée 8 ans (jusqu'à l'abattement), PEA passé 5 ans, compte-titres ; puis le matelas
  (livrets) et ce qui attend (date d'ouverture inconnue, date clé pas encore passée, PER et PEE bloqués). Dates
  d'ouverture : onglet facultatif envelopes (lib/envelopeAccounts.js) ; ordre : lib/fireOrder.js. Règles françaises
  de 2026 en résumé : une information, pas un conseil fiscal.
  Props : `portfolio` (table portfolio), `fireIso` (ta date FIRE, AAAA-MM-JJ, ou aujourd'hui).
-->
<template>
  <section aria-labelledby="titre-ordre" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="fire-order">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-ordre" class="text-h3 text-ink">{{ t('fireOrder.title') }}</h2>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('fireOrder.lead', { date: formatDateLong(fireIso) }) }}</p>
    </div>
    <p v-if="!order.length" class="p-4 text-sm text-ink-2 sm:p-6">{{ t('fireOrder.none') }}</p>
    <ol v-else class="divide-y divide-line">
      <li v-for="(group, i) in order" :key="group.step" class="grid gap-3 px-4 py-4 sm:grid-cols-[2rem_minmax(0,1fr)_minmax(0,1.2fr)] sm:px-6" :data-testid="`fire-order-${group.step}`">
        <span
          class="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold"
          :class="NUMBERED.includes(group.step) ? 'bg-accent text-on-accent' : 'border-2 border-line-strong text-ink-3'"
          aria-hidden="true"
        >{{ NUMBERED.includes(group.step) ? i + 1 : '·' }}</span>
        <div>
          <h3 class="font-semibold text-ink">{{ t(`fireOrder.steps.${group.step}.title`) }}</h3>
          <p class="mt-1 text-sm text-ink-2">{{ t(`fireOrder.steps.${group.step}.text`) }}</p>
        </div>
        <ul class="space-y-1.5 text-sm">
          <li v-for="item in group.envelopes" :key="item.name" class="flex flex-wrap items-baseline justify-between gap-x-4">
            <span class="font-medium text-ink">{{ item.name }}</span>
            <span class="tabular-nums text-ink">{{ formatAmount(item.amount) }}</span>
            <span v-if="item.keyDate" class="w-full text-xs text-ink-3">{{ t(item.keyReached ? 'fireOrder.keyPassed' : 'fireOrder.keyAhead', { date: formatDateLong(item.keyDate) }) }}</span>
          </li>
        </ul>
      </li>
    </ol>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTable } from '../../composables/useTable.js'
import { envelopeAccounts } from '../../lib/envelopeAccounts.js'
import { envelopeTotals, withdrawalOrder } from '../../lib/fireOrder.js'
import { formatAmount, formatDateLong } from '../../lib/format.js'
import { usageSubtypes, withoutUsage } from '../../lib/usageWealth.js'

const props = defineProps({
  portfolio: { type: Object, default: null }, // table portfolio
  fireIso: { type: String, required: true }, // date FIRE (AAAA-MM-JJ), ou aujourd'hui
})

const { t } = useI18n()

/** Étapes où retirer, numérotées ; les autres sont des remarques. */
const NUMBERED = ['allowance', 'pea', 'taxed']

const envelopes = useTable('envelopes') // facultative : dates d'ouverture
const order = computed(() => {
  if (!props.portfolio) return []
  const totals = envelopeTotals(withoutUsage(props.portfolio, usageSubtypes.value))
  const accounts = envelopes.data.value ? envelopeAccounts(envelopes.data.value, props.fireIso) : []
  return withdrawalOrder(totals, accounts)
})
</script>
