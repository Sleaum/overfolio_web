<!--
  Enveloppe d'un graphique ECharts : taille, texte alternatif, animations coupées si demandé, thème du mode actif
  (clair ou sombre, lib/echartsThemes.js) ; en sombre, les couleurs des séries passent à leur jumelle sombre
  (forMode de lib/palette.js). Redessiné quand on bascule le bouton Privacy (montants masqués).
  `option` vient de lib/charts/*.js ; `label` décrit le graphique pour les lecteurs d'écran
  (la vue « Tableau » donne les mêmes chiffres en texte).
-->
<template>
  <div
    class="w-full overflow-x-auto"
    :tabindex="minWidth ? 0 : undefined"
    :role="minWidth ? 'region' : undefined"
    :aria-label="minWidth ? t('chartUi.horizontalScroll', { label: chartLabel }) : undefined"
  >
    <VChart
      class="w-full"
      :style="{ height: `${height}px`, minWidth: minWidth ? `${minWidth}px` : undefined }"
      :option="finalOption"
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
import { computed } from 'vue'
import VChart from 'vue-echarts'
import '../../lib/echartsSetup.js'
import { THEME_NAMES } from '../../lib/echartsThemes.js'
import { useReducedMotion } from '../../composables/useReducedMotion.js'
import { pdfExport } from '../../lib/pdfExport.js'
import { privacyMode } from '../../lib/privacy.js'
import { useTheme } from '../../composables/useTheme.js'
import { forMode } from '../../lib/palette.js'

const { t } = useI18n()
const chartLabel = computed(() => props.label || t('chartUi.chartDefault'))

const props = defineProps({
  option: { type: Object, required: true },
  height: { type: Number, default: 360 },
  minWidth: { type: Number, default: 0 },
  label: { type: String, default: '' }, // vide : « Graphique » dans la langue active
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
</script>
