// Rubrique « Explore » : ce qui vient de l'extérieur de ton patrimoine. Une entrée dans l'en-tête et le pied de page
// pour les pages Allocation (/explore/classic, les portefeuilles modèles, /explore/legends et /explore/compare, accès complet), Macro (/macro/…, accès complet)
// et Resources (/resources/…, tout compte connecté), avec un même menu à gauche.
// Macro et Resources sont en bêta (`beta` : pastille à côté du nom de l'entrée).
import { MENU_NAMES } from '../i18n/menu.js'
import { RESOURCES_PATH, hasFullAccess } from './access.js'
import { RESOURCE_ASSETS } from './resources.js'

export const CLASSIC_PATH = '/explore/classic'
export const LEGENDS_PATH = '/explore/legends'
export const COMPARE_PATH = '/explore/compare'

const MACRO_PAGES = ['overview', 'rates', 'inflation', 'labor', 'leading', 'markets', 'megatrends', 'calendar']

/** Onglets en haut des pages d'Allocation, de Macro et de Resources (components/PageTabs.vue). */
export const ALLOCATION_TABS = [
  { key: 'classic', to: CLASSIC_PATH, title: MENU_NAMES.classic }, // portefeuilles modèles
  { key: 'legends', to: LEGENDS_PATH, title: MENU_NAMES.legends, beta: true }, // investisseurs légendaires
  { key: 'compare', to: COMPARE_PATH, title: MENU_NAMES.compare, beta: true }, // ton patrimoine face aux deux
]
export const MACRO_TABS = MACRO_PAGES.map((key) => ({ key, to: `/macro/${key}`, title: MENU_NAMES[`mac_${key}`] }))
export const RESOURCE_TABS = RESOURCE_ASSETS

// Trois entrées, au même niveau ; Allocation, Macro et Resources ouvrent leur premier onglet
export const EXPLORE_MENU = [
  { key: 'allocation', to: CLASSIC_PATH, title: MENU_NAMES.allocation },
  { key: 'macro', to: MACRO_TABS[0].to, title: MENU_NAMES.macroSection, beta: true },
  { key: 'resources', to: RESOURCE_TABS[0].to, title: MENU_NAMES.resources, beta: true },
]

export const EXPLORE_WIDTH = { column: 'lg:w-56', content: 'page-container' }

/** Page ouverte par « Explore » : Macro avec un accès complet, sinon Resources, ouvertes à tout compte connecté (un visiteur passe par la connexion). */
export const explorePath = (session) => (hasFullAccess(session) ? '/macro' : RESOURCES_PATH)
