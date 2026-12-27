// Pages du site selon le niveau d'accès (mêmes règles que le serveur : backend/core/access.py).
//
//   publiques      présentation (/), connexion (/newpage), pages légales (/legal, /privacy, /terms), Tutorial et Demo de la
//                  rubrique GoogleSheet, et Charts en mode démo (lib/demo.js, données fictives) : sans session ;
//   membres        GoogleSheet (/googlesheet, /googlesheet/tutorial, /googlesheet/monthly-copy, /googlesheet/demo) et abonnement (/abonnement) : compte
//                  connecté, même sans accès complet, pour brancher sa feuille et vérifier qu'Overfolio la lit bien ;
//                  Resources (/resources/…, liens vers des ressources publiques) ;
//                  et Charts en mode démo (lib/demo.js) : les feuilles de démo seulement, jamais la sienne ;
//   accès complet  tout le reste (Charts, Plan, Macro…) ;
//   en démo        (profil de démo choisi, lib/demo.js) Plan, Macro et Resources sont fermés à tout compte
//                  connecté : la garde mène à la page Demo, qui dit pourquoi (?locked=plan…) ;
//   propriétaire   page Admin (/owner) et rubrique Visibility (/visibility/charts, /visibility/plan,
//                  /visibility/macro, /visibility/resources) : seulement le propriétaire du site (OWNER_EMAILS),
//                  les autres vont à l'accueil.
//
// Le serveur refuse de toute façon l'API à qui n'a pas le droit (401, 402 subscription_required) : la garde du
// routeur évite seulement d'ouvrir une page qui ne pourrait rien afficher.

import { LOGIN_PATH } from './auth.js'
import { LEGAL_PATHS } from './legalPages.js'
import { DEMO_PATH, demoLockedSection, isChartsPath } from './demo.js'

export const SUBSCRIPTION_PATH = '/abonnement'
export const OWNER_PATH = '/owner'
// Rubrique Visibility (views/VisibilityLayout.vue) : /visibility/charts, /plan, /macro, /resources
export const VISIBILITY_PATH = '/visibility'
export const VISIBILITY_KINDS = ['charts', 'plan', 'macro', 'resources']

/** Vrai pour une page du propriétaire seulement : Admin et toute la rubrique Visibility. */
export const isOwnerPath = (path) => path === OWNER_PATH || path === VISIBILITY_PATH || path.startsWith(`${VISIBILITY_PATH}/`)
export const TUTORIAL_PATH = '/googlesheet/tutorial'
export const PUBLIC_PATHS = new Set(['/', LOGIN_PATH, TUTORIAL_PATH, DEMO_PATH, ...Object.values(LEGAL_PATHS)])
export const RESOURCES_PATH = '/resources'
export const MEMBER_PATHS = new Set(['/googlesheet', '/googlesheet/monthly-copy', SUBSCRIPTION_PATH])

/** Vrai si la page s'ouvre sans session : présentation, connexion, pages légales, Tutorial et Demo. */
export const isPublicPath = (path) => PUBLIC_PATHS.has(path)

/** Vrai si la page s'ouvre à tout compte connecté, même sans abonnement : GoogleSheet, abonnement et Resources. */
export const isMemberPath = (path) => MEMBER_PATHS.has(path) || path === RESOURCES_PATH || path.startsWith(`${RESOURCES_PATH}/`)

/**
 * Où mène une navigation vers `to` : true (la page s'ouvre) ou l'adresse à ouvrir à la place, avec la page demandée
 * en `next`. `session` : { authenticated, level, owner } (lib/auth.js). `demo` : profil de démo choisi (lib/demo.js),
 * qui ouvre Charts à un membre et à un visiteur.
 */
export function guardTarget(to, session, demo = '') {
  // Démo en cours : Plan, Macro et Resources fermés (Resources aussi, bien qu'ouverte aux membres)
  const locked = demo && session.authenticated ? demoLockedSection(to.path) : ''
  if (locked) return { path: DEMO_PATH, query: { locked } }
  if (isPublicPath(to.path) || (demo && isChartsPath(to.path))) return true
  if (!session.authenticated) return { path: LOGIN_PATH, query: { next: to.fullPath } }
  if (isOwnerPath(to.path)) return session.owner ? true : { path: '/' }
  if (session.level === 'full' || isMemberPath(to.path)) return true
  return { path: SUBSCRIPTION_PATH, query: { next: to.fullPath } }
}

/** Page ouverte par « Sheet » : Demo pour un visiteur (Connection demande un compte), sinon Connection. */
export const sheetPath = (session) => (session.loaded && !session.authenticated ? DEMO_PATH : '/googlesheet')

/** Vrai si le compte a un accès complet (tout le site). */
export const hasFullAccess = (session) => Boolean(session.authenticated && session.level === 'full')
