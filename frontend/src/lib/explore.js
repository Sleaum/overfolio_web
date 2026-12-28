// Rubrique « Explore » : ce qui vient de l'extérieur de ton patrimoine. Une entrée dans l'en-tête et le pied de page
// pour les pages Classic (/explore/classic, les portefeuilles modèles, accès complet), Macro (/macro/…, accès complet)
// et Resources (/resources/…, tout compte connecté), avec un même menu à gauche.
// Macro et Resources sont en bêta (`sectionBeta` : pastille à côté du titre du groupe).
import { MENU_NAMES } from '../i18n/menu.js'
import { RESOURCES_PATH, hasFullAccess } from './access.js'
import { RESOURCE_ASSETS } from './resources.js'

export const CLASSIC_PATH = '/explore/classic'

const MACRO_PAGES = ['overview', 'rates', 'inflation', 'labor', 'leading', 'markets', 'megatrends', 'calendar']

export const EXPLORE_MENU = [
  { key: 'classic', to: CLASSIC_PATH, title: MENU_NAMES.classic, section: MENU_NAMES.allocation },
  ...MACRO_PAGES.map((key, i) => ({
    key,
    to: `/macro/${key}`,
    title: MENU_NAMES[`mac_${key}`],
    ...(i === 0 ? { section: MENU_NAMES.macroSection, sectionBeta: true } : {}),
  })),
  ...RESOURCE_ASSETS.map((item, i) => (i === 0 ? { ...item, section: MENU_NAMES.resources, sectionBeta: true } : item)),
]

export const EXPLORE_WIDTH = { column: 'lg:w-56', content: 'page-container' }

/** Page ouverte par « Explore » : Macro avec un accès complet, sinon Resources, ouvertes à tout compte connecté (un visiteur passe par la connexion). */
export const explorePath = (session) => (hasFullAccess(session) ? '/macro' : RESOURCES_PATH)
