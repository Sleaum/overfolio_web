// Panneau « Chiffres » du menu de Charts, sur grand écran (components/SideFigures.vue) : la page ouverte y publie ses
// chiffres clés. Sur petit écran (menu en onglets) et dans le PDF, ils restent dans la page : les blocs qu'ils doublent
// portent la classe `inMenuClass`. Fonctions testées dans tests/sideFigures.test.js.

import { computed, onUnmounted, shallowRef, watch } from 'vue'
import { formatDecimal } from './format.js'
import { pdfExport } from './pdfExport.js'
import { t } from '../i18n/index.js'

/** Panneau affiché : { period, rows, note, owner } ou null. Une ligne : { key, label, value, negative?, sub?, hint?, heading? }. */
export const sideFigures = shallowRef(null)

/** Classe d'un bloc de page repris dans le menu : masqué sur grand écran, sauf pendant l'export PDF. */
export const inMenuClass = computed(() => (pdfExport.running ? '' : 'lg:hidden'))

/** Publie le panneau de la page : `build()` renvoie { period, rows, note } ou null. Retiré quand la page se ferme. */
export function useSideFigures(build) {
  const owner = Symbol('page')
  watch(
    computed(build),
    (panel) => {
      if (panel?.rows?.length) sideFigures.value = { ...panel, owner }
      else if (sideFigures.value?.owner === owner) sideFigures.value = null
    },
    { immediate: true },
  )
  // La page suivante a pu publier avant que celle-ci ne se ferme : ne retirer que le sien
  onUnmounted(() => {
    if (sideFigures.value?.owner === owner) sideFigures.value = null
  })
}

/** Ligne du panneau d'après une case de components/KeyFigures.vue, avec au besoin un libellé plus court. */
export const sideRow = (item, extra = {}) =>
  item && { key: item.key, label: item.label, value: item.value, negative: item.negative, hint: item.hint, ...extra }

/** Écart entre ta performance et celle d'un ETF, en points : « +1,2 pt », ou '–' si l'une manque. */
export function gapRow(own, other, name) {
  if (own === null || own === undefined || other === null || other === undefined) return null
  const points = (own - other) * 100
  const sign = points > 0 ? '+' : points < 0 ? '−' : ''
  return {
    key: 'gap',
    label: t('sideFigures.gap', { name }),
    value: t('sideFigures.points', { n: `${sign}${formatDecimal(Math.abs(points))}` }),
    negative: points < 0,
    sub: true,
  }
}
