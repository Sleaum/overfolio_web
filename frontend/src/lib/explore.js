// Rubrique « Explore » : ce qui vient de l'extérieur de ton patrimoine. Une entrée dans l'en-tête et le pied de page
// pour les pages Classic (/explore/classic, les portefeuilles modèles, accès complet), Macro (/macro/…, accès complet)
// et Resources (/resources/…, tout compte connecté), avec un même menu à gauche.
// Macro et Resources sont en bêta (`beta` : pastille à côté du nom de l'entrée).
import { MENU_NAMES } from '../i18n/menu.js'
import { RESOURCES_PATH, hasFullAccess } from './access.js'
import { RESOURCE_ASSETS } from './resources.js'

export const CLASSIC_PATH = '/explore/classic'

const MACRO_PAGES = ['overview', 'rates', 'inflation', 'labor', 'leading', 'markets', 'megatrends', 'calendar']

// Trois entrées ; les pages de l'entrée ouverte se déplient dessous (`children`, components/SectionLayout.vue).
export const EXPLORE_MENU = [
  { key: 'allocation', title: MENU_NAMES.allocation, children: [{ key: 'classic', to: CLASSIC_PATH, title: MENU_NAMES.classic }] },
  {
    key: 'macro',
    title: MENU_NAMES.macroSection,
    beta: true,
    children: MACRO_PAGES.map((key) => ({ key, to: `/macro/${key}`, title: MENU_NAMES[`mac_${key}`] })),
  },
  { key: 'resources', title: MENU_NAMES.resources, beta: true, children: RESOURCE_ASSETS },
].map((entry) => ({ ...entry, to: entry.children[0].to })) // une entrée ouvre sa première page

export const EXPLORE_WIDTH = { column: 'lg:w-56', content: 'page-container' }

/** Page ouverte par « Explore » : Macro avec un accès complet, sinon Resources, ouvertes à tout compte connecté (un visiteur passe par la connexion). */
export const explorePath = (session) => (hasFullAccess(session) ? '/macro' : RESOURCES_PATH)
