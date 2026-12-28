<!--
  D'où vient une variation, en cascade (lib/monthBridge.js). Annual review : celle de l'année
  (lib/annualReview.js, avec les impôts à part) ; Month review : celle d'un mois choisi (lib/monthReview.js). Textes dans
  la rubrique `rubric`. Une ligne par étape : patrimoine au
  départ, versements, retraits et impôts, gain de tes placements, variation du mois, patrimoine d'aujourd'hui. Les
  montants sont écrits en toutes lettres ; les barres, sur une échelle commune, ne sont qu'un repère visuel (cachées aux
  lecteurs d'écran). Hausse en bleu, baisse en rouge, variation du mois en bleu nuit (lib/palette.js).
-->
<template>
  <ul class="divide-y divide-line" :aria-label="t(`${rubric}.a11y`)" data-testid="month-bridge">
    <li class="flex items-baseline justify-between gap-3 py-2.5">
      <span class="text-ink">{{ t(`${rubric}.valueAt`, { date: formatDateLong(bridge.start.iso) }) }}</span>
      <span class="shrink-0 whitespace-nowrap font-semibold tabular-nums text-ink">{{ formatAmount(bridge.start.value) }}</span>
    </li>
    <li v-for="bar in bars" :key="bar.key" class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2.5 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_7rem]">
      <span :class="bar.key === 'change' ? 'font-semibold text-ink' : 'text-ink'">
        {{ t(`${rubric}.${bar.key}`) }}
        <span v-if="bar.key === 'gain'" class="block text-xs text-ink-3">{{ t(`${rubric}.gainHint`) }}</span>
        <!-- Part financière et part d'usage, si inout les distingue (colonne « Patrimoine ») -->
        <span v-else-if="bar.split" class="block text-xs tabular-nums text-ink-3" :data-testid="`bridge-split-${bar.key}`"><template v-for="(part, index) in splitText(bar.split).split(' · ')" :key="part">{{ index ? ' · ' : '' }}<span class="whitespace-nowrap">{{ part }}</span></template></span>
      </span>
      <span class="relative col-span-2 row-start-2 h-3 sm:col-span-1 sm:row-start-auto" aria-hidden="true">
        <span class="absolute inset-y-0 w-px bg-line-strong" :style="{ left: `${bar.zero}%` }"></span>
        <span
          class="absolute inset-y-0 rounded-[3px]"
          :style="{ left: `${bar.left}%`, width: `${bar.width}%`, backgroundColor: colorOf(bar) }"
        ></span>
      </span>
      <span
        class="col-start-2 row-start-1 whitespace-nowrap text-right tabular-nums sm:col-start-auto sm:row-start-auto"
        :class="bar.key === 'change' ? 'font-bold text-ink' : 'font-semibold text-ink'"
      >
        {{ formatAmountChange(bar.amount) }}
      </span>
    </li>
    <li class="flex items-baseline justify-between gap-3 py-2.5">
      <span class="text-ink">{{ t(`${rubric}.valueAt`, { date: formatDateLong(bridge.end.iso) }) }}</span>
      <span class="shrink-0 whitespace-nowrap font-semibold tabular-nums text-ink">{{ formatAmount(bridge.end.value) }}</span>
    </li>
  </ul>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { bridgeBars } from '../lib/monthBridge.js'
import { splitText } from '../lib/flowWealth.js'
import { formatAmount, formatAmountChange, formatDateLong } from '../lib/format.js'
import { BLUE, NAVY, NEGATIVE, seriesColor } from '../lib/palette.js'

const { t } = useI18n()

const props = defineProps({
  bridge: { type: Object, required: true }, // annualReview de lib/annualReview.js, ou monthReview de lib/monthReview.js
  rubric: { type: String, required: true }, // textes : a11y, valueAt, une clé par barre, gainHint
})

const bars = computed(() => bridgeBars(props.bridge.steps))
// Couleurs des séries, éclaircies en sombre (seriesColor)
const colorOf = (bar) => seriesColor(bar.key === 'change' ? NAVY : bar.amount < 0 ? NEGATIVE : BLUE)
</script>
