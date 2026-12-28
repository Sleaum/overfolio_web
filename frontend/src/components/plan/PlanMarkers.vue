<!--
  Les repères ①②③④ de Your plan : leurs années écrites, puis une piste chacun au-dessus du graphique (mêmes marges, lib/charts/lifeWealth.js) : on les
  fait glisser à la souris ou au doigt, ou avec les flèches du clavier ; l'année est gardée quand on lâche.
  L'axe finit au décès : pour le repousser, on tire ④ au-delà du bord droit (jusqu'à `max`), son année s'écrit au-dessus.
  `markers` : [{ key, n, label, year, min, max, solved?, note? }] ; solved : année calculée, champ vide ; note : texte après l'année ; `years` : les années
  de l'axe ; `noBirthYear` : pas de repère ③ sans année de naissance, un lien vers ce champ à la place. Émet `move` (key, année).
  Un clic sur le nom d'un repère mène à son champ (lib/planJump.js) ; le rond, lui, ne fait que glisser.
-->
<template>
  <div data-testid="plan-markers">
    <ul class="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
      <li v-for="marker in markers" :key="marker.key">
        <button type="button" :class="LINK" :title="t('lifePlan.markers.open')" :data-testid="`marker-link-${marker.key}`" @click="jumpTo(MARKER_FIELDS[marker.key])">
          <MarkerBadge :n="marker.n" />
          <span class="font-medium text-accent group-hover:underline">{{ marker.label }}</span>
          <span class="font-semibold tabular-nums text-ink">{{ yearOf(marker) }}</span>
          <span v-if="marker.solved && held?.key !== marker.key" class="text-xs text-ink-3">({{ t('planBar.solved') }})</span>
          <span v-else-if="marker.note && held?.key !== marker.key" class="text-xs text-ink-3">({{ marker.note }})</span>
        </button>
      </li>
      <li v-if="noBirthYear">
        <button type="button" :class="LINK" data-testid="marker-link-birth-year" @click="jumpTo(BIRTH_YEAR_FIELD)">
          <MarkerBadge :n="3" />
          <span class="font-medium text-accent group-hover:underline">{{ t('lifePlan.markers.noBirthYear') }}</span>
        </button>
      </li>
    </ul>
    <div v-for="marker in markers" :key="marker.key" class="relative h-7">
      <div class="absolute inset-y-0" :style="{ left: `${CHART_SIDES.left}px`, right: `${CHART_SIDES.right}px` }" data-track>
        <div class="absolute inset-x-0 top-1/2 h-px bg-line" aria-hidden="true"></div>
        <div
          :id="markerId(marker.key)"
          role="slider"
          tabindex="0"
          class="absolute top-1/2 z-10 flex h-7 w-7 cursor-ew-resize -translate-x-1/2 -translate-y-1/2 touch-none select-none items-center justify-center rounded-full border-2 border-accent bg-paper text-xs font-bold text-accent focus-visible:ring-2 focus-visible:ring-accent"
          :class="spotlight === markerId(marker.key) ? 'outline outline-2 outline-offset-4 outline-accent' : 'focus:outline-none'"
          :style="{ left: `${fraction(yearOf(marker)) * 100}%` }"
          :aria-label="marker.label"
          :aria-valuemin="marker.min"
          :aria-valuemax="marker.max"
          :aria-valuenow="yearOf(marker)"
          :data-testid="`marker-${marker.key}`"
          @pointerdown="grab($event, marker)"
          @pointermove="drag($event, marker)"
          @pointerup="drop(marker)"
          @pointercancel="held = null"
          @keydown="key($event, marker)"
        >
          {{ marker.n }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import MarkerBadge from './MarkerBadge.vue'
import { CHART_SIDES } from '../../lib/charts/lifeWealth.js'
import { BIRTH_YEAR_FIELD, MARKER_FIELDS, jumpTo, markerId, spotlight } from '../../lib/planJump.js'

const props = defineProps({
  markers: { type: Array, required: true },
  years: { type: Array, required: true },
  noBirthYear: { type: Boolean, default: false },
})
const emit = defineEmits(['move'])
const { t } = useI18n()
const LINK = 'group inline-flex items-center gap-1.5 py-1 text-left underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'

// Repère en train d'être déplacé : { key, year, track }
const held = ref(null)
const yearOf = (marker) => (held.value?.key === marker.key ? held.value.year : marker.year)
const clamp = (marker, year) => Math.min(marker.max, Math.max(marker.min, year))
/** Place d'une année sur l'axe : le milieu de sa colonne. */
const fraction = (year) => Math.min(1, Math.max(0, (year - props.years[0] + 0.5) / props.years.length))

function grab(event, marker) {
  event.target.setPointerCapture?.(event.pointerId)
  held.value = { key: marker.key, year: marker.year, track: event.target.closest('[data-track]') }
}
function drag(event, marker) {
  if (held.value?.key !== marker.key) return
  const box = held.value.track.getBoundingClientRect()
  if (!(box.width > 0)) return
  const column = Math.floor(((event.clientX - box.left) / box.width) * props.years.length)
  held.value = { ...held.value, year: clamp(marker, props.years[0] + column) }
}
function drop(marker) {
  if (held.value?.key !== marker.key) return
  const { year } = held.value
  held.value = null
  if (year !== marker.year) emit('move', marker.key, year)
}

const STEPS = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5 }
function key(event, marker) {
  const year = event.key === 'Home' ? marker.min : event.key === 'End' ? marker.max : event.key in STEPS ? clamp(marker, marker.year + STEPS[event.key]) : null
  if (year === null) return
  event.preventDefault()
  if (year !== marker.year) emit('move', marker.key, year)
}
</script>
