// Your plan : aller du repère ①②③④ du graphique à son champ, et du champ au repère (components/plan/PlanMarkers.vue,
// PlanForm.vue, PensionTable.vue). L'arrivée est amenée au milieu de l'écran, prend le focus et reste encadrée 2 s.

import { ref } from 'vue'

/** Repère -> identifiant de son champ dans la page. ③ : la ligne de l'âge choisi, dans le tableau des pensions. */
export const MARKER_FIELDS = { monthlyEnd: 'cible-monthlyEnd', withdrawalStart: 'cible-withdrawalStart', retirement: 'plan-retirement-age', death: 'cible-lastAge' }
export const BIRTH_YEAR_FIELD = 'fire-naissance'
/** Le contraire, pour les champs de PlanForm.vue : identifiant -> { key, n }. */
export const FIELD_MARKERS = {
  'cible-monthlyEnd': { key: 'monthlyEnd', n: 1 },
  'cible-withdrawalStart': { key: 'withdrawalStart', n: 2 },
  'cible-lastAge': { key: 'death', n: 4 }, // sur le graphique avec une année de naissance seulement
}

/** Identifiant du rond d'un repère, au-dessus du graphique. */
export const markerId = (key) => `plan-marker-${key}`

/** Encadré de l'arrivée : un contour, qui ne déplace rien. */
export const SPOTLIGHT_CLASS = 'rounded-lg outline outline-2 outline-offset-4 outline-accent'
const SPOTLIGHT_MS = 2000

/** Identifiant de l'élément encadré en ce moment, ou null. */
export const spotlight = ref(null)
let timer = null

/** Amène l'élément `id` au milieu de l'écran, lui donne le focus (ou à son premier champ) et l'encadre. */
export function jumpTo(id) {
  const element = document.getElementById(id)
  if (!element) return
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  element.scrollIntoView?.({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
  const target = element.matches('input, [tabindex]') ? element : element.querySelector('input')
  target?.focus({ preventScroll: true })
  spotlight.value = id
  clearTimeout(timer)
  timer = setTimeout(() => (spotlight.value = null), SPOTLIGHT_MS)
}
