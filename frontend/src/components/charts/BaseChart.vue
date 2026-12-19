<!--
  Enveloppe d'un graphique ECharts : taille, texte alternatif, animations coupées si demandé, thème du mode actif
  (clair ou sombre, lib/echartsThemes.js) ; en sombre, les couleurs des séries passent à leur jumelle sombre
  (forMode de lib/palette.js). Sous 560 px de large (téléphone), l'option est remise en page pour tenir dans l'écran
  (forWidth de lib/phoneLayout.js : légende dessous, petits graphiques empilés, barres couchées si `phone.horizontal`) ;
  seules les cartes de chaleur gardent une largeur minimale (`minWidth`), avec défilement horizontal. Redessiné quand on bascule le bouton Privacy (montants masqués).
  `option` vient de lib/charts/*.js ; `label` décrit le graphique pour les lecteurs d'écran
  (la vue « Tableau » donne les mêmes chiffres en texte).
-->
<template>
  <div
    ref="box"
    class="w-full overflow-x-auto"
    :tabindex="minWidth ? 0 : undefined"
    :role="minWidth ? 'region' : undefined"
    :aria-label="minWidth ? t('chartUi.horizontalScroll', { label: chartLabel }) : undefined"
  >
    <VChart
      class="w-full"
      :style="{ height: `${layout.height}px`, minWidth: minWidth ? `${minWidth}px` : undefined }"
      :option="layout.option"
      :theme="isDark ? THEME_NAMES.dark : THEME_NAMES.light"
      :update-options="{ notMerge: true }"
      autoresize
      role="img"
      :aria-label="chartLabel"
    />
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import VChart from 'vue-echarts'
import '../../lib/echartsSetup.js'
import { THEME_NAMES } from '../../lib/echartsThemes.js'
import { useReducedMotion } from '../../composables/useReducedMotion.js'
import { pdfExport } from '../../lib/pdfExport.js'
import { privacyMode } from '../../lib/privacy.js'
import { useTheme } from '../../composables/useTheme.js'
import { forMode } from '../../lib/palette.js'
import { forWidth } from '../../lib/phoneLayout.js'

const { t } = useI18n()
const chartLabel = computed(() => props.label || t('chartUi.chartDefault'))

const props = defineProps({
  option: { type: Object, required: true },
  height: { type: Number, default: 360 },
  minWidth: { type: Number, default: 0 },
  label: { type: String, default: '' }, // vide : « Graphique » dans la langue active
  // Réglages pour le téléphone (spec.phone) : { horizontal: true, rowHeight } pour coucher des barres verticales ;
  // { option } pour une retouche propre au graphique (lib/phoneLayout.js)
  phone: { type: Object, default: null },
})

const reducedMotion = useReducedMotion()
// Pendant l'export PDF (bouton PDF du menu du compte) : pas d'animation, le graphique est complet dès qu'il est dessiné

const { isDark } = useTheme()

// Bouton Privacy : les étiquettes d'axes et les infobulles lisent le mode au moment du dessin ; une nouvelle option
// (copie) fait redessiner le graphique quand on bascule
const finalOption = computed(() => {
  // En sombre : couleurs des séries éclaircies (lib/theme.js, SERIES_COLORS) ; une copie dans les deux cas
  const themed = isDark.value ? forMode(props.option, 'dark') : props.option
  const option = privacyMode.value && themed === props.option ? { ...themed } : themed
  return reducedMotion.value || pdfExport.running ? { ...option, animation: false } : option
})

// Largeur disponible, suivie au redimensionnement : la mise en page « téléphone » se décide sur elle
const box = ref(null)
const width = ref(0)
let observer = null
onMounted(() => {
  width.value = box.value?.clientWidth ?? 0
  if (typeof ResizeObserver === 'undefined' || !box.value) return
  observer = new ResizeObserver(([entry]) => {
    width.value = Math.round(entry.contentRect.width)
  })
  observer.observe(box.value)
})
onBeforeUnmount(() => observer?.disconnect())

const layout = computed(() => forWidth(finalOption.value, props.height, props.minWidth ? 0 : width.value, props.phone))
</script>
