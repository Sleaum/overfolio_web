<!--
  Month review : ce qu'il faut retenir du mois, dans le patrimoine financier (lib/monthReview.js) : les tickers dont le
  prix a le plus aidé, ceux qui ont le plus pesé, et tes achats et ventes (lignes nouvelles et sorties comprises).
-->
<template>
  <section aria-labelledby="titre-mois-retenir" class="rounded-xl border border-line bg-paper shadow-soft" data-testid="month-highlights">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-mois-retenir" class="text-h3 text-ink">{{ t('monthReview.highlights.title') }}</h2>
      <p class="mt-1 text-sm text-ink-2">{{ t('monthReview.highlights.lead', { share: percentPrecise(MIN_MOVE) }) }}</p>
    </div>
    <div class="grid gap-6 p-4 sm:p-6 md:grid-cols-3">
      <div v-for="block in blocks" :key="block.key" class="min-w-0" :data-testid="`month-highlights-${block.key}`">
        <h3 class="text-sm font-semibold text-ink">{{ t(`monthReview.highlights.${block.key}`) }}</h3>
        <p v-if="!block.items.length" class="mt-2 text-sm text-ink-3">{{ block.empty }}</p>
        <ul v-else class="mt-1 divide-y divide-line">
          <li v-for="item in block.items" :key="item.key" class="flex items-baseline justify-between gap-3 py-2 text-sm">
            <span class="min-w-0 break-words text-ink">
              {{ item.label }}
              <span class="block text-xs text-ink-3">{{ item.hint }}</span>
            </span>
            <span class="shrink-0 whitespace-nowrap font-semibold tabular-nums" :class="block.colored && item.amount < 0 ? 'text-danger' : 'text-ink'">{{ formatAmountChange(item.amount) }}</span>
          </li>
        </ul>
        <p v-if="block.more" class="mt-1 text-xs text-ink-3">{{ t('monthReview.highlights.more', { count: block.more }, block.more) }}</p>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatAmountChange, formatChange, percentPrecise } from '../lib/format.js'
import { MIN_MOVE } from '../lib/monthReview.js'

const { t } = useI18n()

const props = defineProps({
  review: { type: Object, required: true }, // bilan du mois (lib/monthReview.js)
})

const MOVES_SHOWN = 5
const priced = (item) => ({ key: item.key, label: item.label, amount: item.gain, hint: item.price === null ? item.ticker : formatChange(item.price) })
const blocks = computed(() => [
  { key: 'best', colored: true, empty: t('monthReview.highlights.noBest'), items: props.review.best.map(priced) },
  { key: 'worst', colored: true, empty: t('monthReview.highlights.noWorst'), items: props.review.worst.map(priced) },
  {
    key: 'moves',
    empty: t('monthReview.highlights.noMoves'),
    items: props.review.moves.slice(0, MOVES_SHOWN).map((move) => ({ ...move, hint: t(`monthReview.highlights.${move.kind}`) })),
    more: Math.max(0, props.review.moves.length - MOVES_SHOWN),
  },
])
</script>
