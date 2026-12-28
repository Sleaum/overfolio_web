// Menu principal du site : les quatre rubriques, communes à l'en-tête (components/Header.vue) et à la barre du bas des
// téléphones (components/BottomBar.vue).
// Noms toujours en anglais (i18n/menu.js), non traduits.
// `under` : adresses qui font partie de la rubrique (anciennes adresses : router/legacyPaths.js, redirigées)
// `beta` : rubrique encore en bêta, mention « Bêta » à côté de son nom
// `icon` : tracé de l'icône, dans la barre du bas et l'en-tête (components/MenuIcon.vue ; viewBox 24 × 24, au trait)
import { MENU_NAMES } from '../i18n/menu.js'
import { sheetPath } from './access.js'
import { session } from './auth.js'
import { demoLockedSection, demoProfile } from './demo.js'
import { explorePath } from './explore.js'
import { PLAN_PATH } from './planMenu.js'

export const MAIN_MENU = [
  {
    label: MENU_NAMES.sheet,
    get to() {
      return sheetPath(session)
    },
    under: ['/googlesheet'],
    icon: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM4 10h16M4 15h16M10 4v16',
  },
  { label: MENU_NAMES.charts, to: '/charts', under: ['/charts'], icon: 'M4 20h16M7 16v-4M12 16V6M17 16V9' },
  {
    label: MENU_NAMES.plan,
    to: PLAN_PATH,
    under: [PLAN_PATH],
    icon: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  },
  {
    label: MENU_NAMES.explore,
    get to() {
      return explorePath(session)
    },
    under: ['/macro', '/explore', '/resources'],
    beta: true,
    icon: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM15.5 8.5l-2 5-5 2 2-5z',
  },
]

/**
 * Vrai pour une rubrique fermée pendant la démo (lib/demo.js) : Plan, Macro et Resources. Pas pour un visiteur : elles
 * le mènent à la connexion, démo ou non.
 */
export const isMenuLocked = (link) => session.authenticated && Boolean(demoProfile.value) && Boolean(demoLockedSection(link.to))

/** Vrai si l'adresse `path` fait partie de la rubrique. */
export const isMenuActive = (link, path) => link.under.some((base) => path === base || path.startsWith(`${base}/`))
