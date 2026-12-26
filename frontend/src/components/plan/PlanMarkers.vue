<!--
  Les repères ①②③ de Your plan : leurs années écrites, puis une piste chacun au-dessus du graphique (mêmes marges, lib/charts/lifeWealth.js) : on les
  fait glisser à la souris ou au doigt, ou avec les flèches du clavier ; l'année est gardée quand on lâche.
  `markers` : [{ key, n, label, year, min, max }] ; `years` : les années de l'axe. Émet `move` (key, année).
-->
<template>
  <div data-testid="plan-markers">
    <ul class="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
      <li v-for="marker in markers" :key="marker.key">
        {{ MARKER_SIGNS[marker.n - 1] }} {{ marker.label }} · <span class="font-semibold tabular-nums text-ink">{{ yearOf(marker) }}</span>
      </li>
    </ul>
    <div v-for="marker in markers" :key="marker.key" class="relative h-7">
      <div class="absolute inset-y-0" :style="{ left: `${CHART_SIDES.left}px`, right: `${CHART_SIDES.right}px` }" data-track>
        <div class="absolute inset-x-0 top-1/2 h-px bg-line" aria-hidden="true"></div>
        <div
          role="slider"
          :tabindex="disabled ? -1 : 0"
          class="absolute top-1/2 z-10 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 touch-none select-none items-center justify-center rounded-full border-2 border-accent bg-paper text-xs font-bold text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          :class="disabled ? 'opacity-50' : 'cursor-ew-resize'"
          :style="{ left: `${fraction(yearOf(marker)) * 100}%` }"
          :aria-label="marker.label"
          :aria-valuemin="marker.min"
          :aria-valuemax="marker.max"
          :aria-valuenow="yearOf(marker)"
          :aria-disabled="disabled || undefined"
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
import { CHART_SIDES, MARKER_SIGNS } from '../../lib/charts/lifeWealth.js'

const props = defineProps({
  markers: { type: Array, required: true },
  years: { type: Array, required: true },
  disabled: { type: Boolean, default: false },
})
const emit = defineEmits(['move'])

// Repère en train d'être déplacé : { key, year, track }
const held = ref(null)
const yearOf = (marker) => (held.value?.key === marker.key ? held.value.year : marker.year)
const clamp = (marker, year) => Math.min(marker.max, Math.max(marker.min, year))
/** Place d'une année sur l'axe : le milieu de sa colonne. */
const fraction = (year) => Math.min(1, Math.max(0, (year - props.years[0] + 0.5) / props.years.length))

function grab(event, marker) {
  if (props.disabled) return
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
  if (props.disabled) return
  const year = event.key === 'Home' ? marker.min : event.key === 'End' ? marker.max : event.key in STEPS ? clamp(marker, marker.year + STEPS[event.key]) : null
  if (year === null) return
  event.preventDefault()
  if (year !== marker.year) emit('move', marker.key, year)
}
</script>
