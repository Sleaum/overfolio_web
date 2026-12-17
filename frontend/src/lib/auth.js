// Connexion avec un compte Google (session Django, voir backend/accounts).
//
// `session` est réactif : l'en-tête (components/AccountMenu.vue) et la page /newpage s'y abonnent.
// Le site est réservé aux comptes connectés et autorisés (droits du serveur : core/access.py) : sans session, toute page sauf
// la présentation renvoie vers /newpage (garde du routeur), et une réponse 401 de l'API aussi (lib/api.js).
// Se connecter est une navigation (pas un fetch) : le serveur part chez Google, puis revient sur `next`.

import { reactive } from 'vue'
import { getSession, logoutSession } from './api.js'

export const session = reactive({
  loaded: false, // première réponse du serveur reçue
  configured: false, // connexion Google réglée sur le serveur (.env)
  authenticated: false,
  user: null, // { email, name, picture }
  level: '', // 'member' (GoogleSheet seulement) ou 'full' (tout le site), lib/access.js ; '' sans session
  owner: false, // propriétaire du site (OWNER_EMAILS du serveur) : menu et page Admin (/owner)
  subscription: null, // abonnement Stripe : { status, paid, current_period_end, trial_end, cancel_at_period_end }
  trialDays: 0, // jours d'essai offerts au prochain abonnement (0 : essai déjà utilisé)
  billing: false, // paiement Stripe configuré sur le serveur
  contactEmail: '', // adresse du pied de page (Signaler un bug, Nous contacter) : CONTACT_EMAIL, sinon le propriétaire
  hiddenPages: [], // pages de Simulation, Models et Resources masquées pour tous (lib/hiddenPages.js, page /owner/pages)
  hiddenCharts: [], // graphiques masqués pour tous par le propriétaire (lib/hiddenCharts.js, page /owner/charts)
  sheetTemplate: '', // lien « Créer une copie » de la feuille modèle (SHEET_TEMPLATE_URL du serveur), '' sans modèle
  error: '', // serveur injoignable : message déjà traduit
})

let firstLogin = false
let firstLoad = null

/**
 * Première lecture de l'état de la connexion, partagée : le démarrage (lib/profile.js) et la garde du routeur
 * (router/index.ts) attendent la même réponse.
 */
export function sessionReady() {
  firstLoad ??= loadSession()
  return firstLoad
}

/** Demande au serveur l'état de la connexion (pose aussi le cookie CSRF). */
export async function loadSession() {
  try {
    const body = await getSession()
    session.configured = Boolean(body.configured)
    session.authenticated = Boolean(body.authenticated)
    session.user = body.user ?? null
    session.level = session.authenticated ? (body.level ?? '') : ''
    session.owner = session.authenticated && body.owner === true
    session.subscription = session.authenticated ? (body.subscription ?? null) : null
    session.trialDays = session.authenticated ? Number(body.trial_days) || 0 : 0
    session.billing = Boolean(body.billing)
    session.sheetTemplate = typeof body.sheet_template === 'string' ? body.sheet_template : ''
    session.contactEmail = typeof body.contact_email === 'string' ? body.contact_email : ''
    session.hiddenPages = Array.isArray(body.hidden_pages) ? body.hidden_pages.filter((id) => typeof id === 'string') : []
    session.hiddenCharts = Array.isArray(body.hidden_charts) ? body.hidden_charts.filter((id) => typeof id === 'string') : []
    session.error = ''
    firstLogin = Boolean(body.first_login)
  } catch (error) {
    session.error = error.message
  } finally {
    session.loaded = true
  }
  return session
}

/** Vrai une seule fois, juste après la création du compte : le site recopie alors ses réglages du navigateur. */
export function takeFirstLogin() {
  const value = firstLogin
  firstLogin = false
  return value
}

export const LOGIN_PATH = '/newpage'

/** Page du site où revenir après la connexion : une adresse interne seulement. */
export function safeNext(value) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')
    ? value
    : '/'
}

/** Part se connecter chez Google, puis revenir sur `next`. */
export function signIn(next = '/') {
  window.location.assign(`/api/auth/google/start/?next=${encodeURIComponent(safeNext(next))}`)
}

/**
 * Déconnexion, puis rechargement complet de la page : plus rien du compte (données, réglages) ne reste affiché,
 * et la garde du routeur renvoie vers la page de connexion.
 */
export async function signOut() {
  const body = await logoutSession()
  session.authenticated = false
  session.user = null
  session.level = ''
  session.owner = false
  session.subscription = null
  session.configured = Boolean(body?.configured)
  window.location.reload()
}
