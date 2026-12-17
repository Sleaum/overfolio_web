// Pages des rubriques Simulation, Models et Resources masquées pour tous, choisies par le propriétaire sur la page
// « Page visibility » (/owner/pages, views/OwnerPagesPage.vue). La liste vient du serveur avec la session
// (GET /api/auth/me/, hidden_pages : session.hiddenPages) et s'enregistre avec PUT /api/owner/pages/ (backend/ownerpanel).
// Identifiant d'une page : « rubrique-entrée » (simulation-monteCarlo, models-target, resources-crypto…).
// Une page masquée sort du menu de sa rubrique ; son adresse mène à la première page encore affichée de la rubrique.
// Une rubrique dont toutes les pages sont masquées sort de l'en-tête et du pied de page, et son adresse mène à l'accueil.

import { session } from './auth.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { MODELS_MENU } from './modelsMenu.js'
import { RESOURCE_ASSETS } from './resources.js'
import { SIMULATION_MENU } from './simulationMenu.js'

const section = (key, base, items) => ({
  key,
  base,
  title: MENU_NAMES[key],
  pages: items.map((item) => ({ ...item, id: `${key}-${item.key}` })),
})

/** Rubriques et leurs pages, dans l'ordre de leurs menus. */
export const PAGE_SECTIONS = [
  section('simulation', '/simulation', SIMULATION_MENU),
  section('models', '/models', MODELS_MENU),
  section('resources', '/resources', RESOURCE_ASSETS),
]

/** Tous les identifiants connus. */
export const ALL_PAGE_IDS = PAGE_SECTIONS.flatMap((item) => item.pages.map((page) => page.id))

const sectionOfPath = (path) => PAGE_SECTIONS.find((item) => path === item.base || path.startsWith(`${item.base}/`)) ?? null

/**
 * Où mène l'adresse `path` quand des pages sont masquées (`hidden` : identifiants) : null si elle s'ouvre, sinon
 * l'adresse de la première page encore affichée de sa rubrique, ou l'accueil s'il n'en reste aucune.
 */
export function hiddenPageTarget(path, hidden = []) {
  const found = sectionOfPath(path)
  const page = found?.pages.find((item) => item.to === path)
  if (!page || !hidden.includes(page.id)) return null
  const next = found.pages.find((item) => !hidden.includes(item.id))
  return { path: next ? next.to : '/' }
}

/** Vrai si la page `id` est affichée (rien n'est masqué tant que la session n'est pas lue). */
export const isPageVisible = (id) => !session.hiddenPages.includes(id)

/** Entrées du menu de la rubrique `key` encore affichées (à lire dans un computed). */
export const visiblePages = (key) => PAGE_SECTIONS.find((item) => item.key === key).pages.filter((page) => isPageVisible(page.id))

/** Vrai si la rubrique garde au moins une page : son lien reste dans l'en-tête et le pied de page. */
export const isSectionVisible = (key) => visiblePages(key).length > 0

/** Vrai si un lien vers `to` (une adresse) mène à une rubrique encore affichée ; les autres liens le sont toujours. */
export const isLinkVisible = (to) => {
  const found = typeof to === 'string' ? PAGE_SECTIONS.find((item) => item.base === to) : null
  return !found || isSectionVisible(found.key)
}
