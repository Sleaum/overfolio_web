// Mode démo de Charts : les pages de Charts, au complet, sur la feuille de démo d'un profil type (données fictives)
// au lieu de ta feuille. Choisi sur la page GoogleSheet > Demo (/googlesheet/demo), gardé par le navigateur
// (lib/preferences.js) jusqu'à « Quitter la démo ».
//
// - Les feuilles viennent du serveur (backend/demo, GET /api/demo/<profil>/data/<onglet>/) : mêmes lignes et mêmes
//   calculs que ta feuille, si bien que les graphiques fonctionnent comme avec l'abonnement.
// - Seule la rubrique Charts passe en démo : GraphiquesLayout.vue fournit le profil (provide DEMO_KEY) à ses pages,
//   et useTable (composables/useTable.js) lit alors la feuille de démo. La page GoogleSheet garde ta feuille.
// - Pendant la démo, Plan, Macro et Resources sont fermés (DEMO_LOCKED) : grisés dans l'en-tête
//   (Header.vue), et la garde du routeur (lib/access.js) mène à la page Demo, qui dit pourquoi ; l'export PDF de tout le
//   site les saute (lib/pdfExport.js). Quitter la démo les rouvre.
// - Un membre (connecté, sans abonnement) et un visiteur (sans compte) peuvent ouvrir Charts en démo (lib/access.js) ; le serveur ne leur ouvre que
//   les feuilles de démo, jamais /api/data/.

import { ref } from 'vue'
import { PLAN_PATH } from './planMenu.js'
import { readPreference, writePreference } from './preferences.js'

export const DEMO_PATH = '/googlesheet/demo'

/** Profils proposés, dans l'ordre de la page (mêmes identifiants que backend/demo/profiles.py). */
export const DEMO_IDS = ['starter', 'young', 'family', 'picker', 'fire', 'retire']

/** Filtres de la page Demo (champ `group` de chaque profil), après « Tous ». */
export const DEMO_GROUPS = ['start', 'family', 'stock', 'income']

/** Clé de provide / inject : le profil de démo de la rubrique Charts (une ref, '' hors démo). */
export const DEMO_KEY = Symbol('demo')

/** L'identifiant s'il est connu, sinon '' (préférence ancienne ou modifiée à la main). */
export function validDemo(id) {
  return typeof id === 'string' && DEMO_IDS.includes(id) ? id : ''
}

/** Profil de démo choisi ('' : pas de démo, Charts montre ta feuille). */
export const demoProfile = ref(validDemo(readPreference('demo')))

export function startDemo(id) {
  const value = validDemo(id)
  demoProfile.value = value
  writePreference('demo', value || null)
}

export function stopDemo() {
  demoProfile.value = ''
  writePreference('demo', null)
}

/** Rubriques fermées pendant la démo : clé (nom dans MENU_NAMES, voir DEMO_LOCKED_MENU) -> adresse de la rubrique. */
export const DEMO_LOCKED = { plan: PLAN_PATH, macro: '/macro', resources: '/resources', explore: '/explore' }

/** Nom de chaque rubrique fermée dans MENU_NAMES (i18n/menu.js). */
export const DEMO_LOCKED_MENU = { plan: 'plan', macro: 'macroSection', resources: 'resources', explore: 'explore' }

/** Clé de la rubrique fermée pendant la démo à laquelle appartient `path` ('plan'…), sinon ''. */
export function demoLockedSection(path) {
  const found = Object.entries(DEMO_LOCKED).find(([, base]) => path === base || path.startsWith(`${base}/`))
  return found ? found[0] : ''
}

/** Vrai pour les adresses de la rubrique Charts (/charts et /charts/…), les seules qui passent en démo. */
export function isChartsPath(path) {
  return path === '/charts' || path.startsWith('/charts/')
}

/** Adresse de la page de Charts à ouvrir en premier pour un profil (`highlight` de son résumé, /api/demo/). */
export function demoStartPath(highlight) {
  return /^[a-z-]+$/.test(highlight ?? '') ? `/charts/${highlight}` : '/charts'
}
