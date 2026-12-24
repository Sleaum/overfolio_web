// Rubrique « Explore » : les données extérieures au patrimoine. Une entrée dans l'en-tête et le pied de page pour les
// pages Macro (/macro/…, accès complet) et Resources (/resources/…, publiques), avec un même menu à gauche. Les
// adresses des pages ne changent pas.
import { MENU_NAMES } from '../i18n/menu.js'
import { RESOURCES_PATH, hasFullAccess } from './access.js'
import { RESOURCE_ASSETS } from './resources.js'

const MACRO_PAGES = ['overview', 'rates', 'inflation', 'labor', 'leading', 'markets', 'megatrends', 'calendar']

export const EXPLORE_MENU = [
  ...MACRO_PAGES.map((key, i) => ({
    key,
    to: `/macro/${key}`,
    title: MENU_NAMES[`mac_${key}`],
    ...(i === 0 ? { section: MENU_NAMES.macroSection } : {}),
  })),
  ...RESOURCE_ASSETS.map((item, i) => (i === 0 ? { ...item, section: MENU_NAMES.resources } : item)),
]

export const EXPLORE_WIDTH = { column: 'lg:w-56', content: 'page-container' }

/** Page ouverte par « Explore » : Macro avec un accès complet, sinon Resources, ouvertes à tous. */
export const explorePath = (session) => (hasFullAccess(session) ? '/macro' : RESOURCES_PATH)
