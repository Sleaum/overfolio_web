// Appels à l'API Django. Chemins relatifs : nginx (ou le proxy de Vite en développement) les envoie au backend.
//
//   GET  /api/data/                 -> [{ name, row_count, synced_at }]
//   GET  /api/data/<onglet>/        -> { name, columns[], rows[{colonne: valeur}], row_count, synced_at,
//                                      types, sheet_names, invalid_cells } : rows lues par le serveur (noms canoniques,
//                                      nombres, dates ISO) ; ?values=raw : cellules de la feuille, sans types
//   POST /api/data/sync/            -> relit tous les onglets de la liste -> { tabs[{ name, ok, row_count, message }], saved, failed }
//   POST /api/data/<onglet>/sync/   -> relit un seul onglet (route gardée, non utilisée par le site)
//   GET    /api/sheet-config/       -> paramètres d'accès au Google Sheet (la clé privée n'est jamais renvoyée)
//   PUT    /api/sheet-config/       -> enregistre les paramètres saisis
//   DELETE /api/sheet-config/       -> efface la configuration du compte (et le fichier Excel gardé)
//   GET    /api/sheet-config/tabs/  -> onglets du document : { mode, tabs[], selected[] }
//   POST   /api/sheet-config/excel/ (multipart, champ file) -> mode 3, fichier Excel importé depuis l'ordinateur :
//                                    { config: comme GET /api/sheet-config/, sync: comme POST /api/data/sync/ }
//   GET    /api/profile/            -> réglages gardés en base : { asset_colors, theme, chart_currencies, chart_assets, display_currency,
//                                    volatility_months, performance_days, model_target, updated_at }
//   PUT    /api/profile/            { un ou plusieurs de ces champs } -> enregistre ceux-là, les autres ne changent pas
//   (mode : 'public_link' = lien public, 'google' = compte Google, 'excel' = fichier Excel importé, 'none' = rien de configuré)
//   GET    /api/auth/me/            -> { configured, authenticated, user?: { email, name, picture }, first_login? }
//   POST   /api/auth/logout/        -> déconnexion
//   GET    /api/auth/google/picker-token/ -> { access_token, expires_in, api_key, app_id } (mode 3, compte connecté)
//   POST   /api/auth/google/drive/revoke/ -> retire l'accès aux feuilles (mode 3)
//   GET    /api/owner/summary/      -> page Admin (propriétaire seulement) : comptes par accès, abonnements, activité
//   GET    /api/owner/accounts/?page=&page_size=&q=&sort= -> { count, page, pages, page_size, sort, results[] }
//   GET    /api/demo/               -> { profiles: [{ id, group, highlight, months, tabs, date, assets, liabilities, net,
//                                    lines, allocation: [{ asset, amount }] }] } : feuilles de démo (montants en euros)
//   GET    /api/demo/<profil>/data/<onglet>/ -> comme /api/data/<onglet>/, sur la feuille de démo du profil
//   (feuilles de démo : ouvertes aux membres, lecture seule ; lib/demo.js)
//   Les données (/api/data/) et la configuration (/api/sheet-config/) sont celles du compte connecté.
//   Toute route exige un compte connecté et autorisé (sauf /api/auth/me/, logout et la connexion avec Google) :
//   401 login_required sans session, 402 subscription_required pour un membre hors de la page GoogleSheet,
//   403 email_not_allowed sans accès, 403 account_blocked (core/access.py).
//   GET    /api/auth/google/start/?next=/page : connexion avec Google (navigation, pas fetch : voir lib/auth.js)
//   Avec une session ouverte, toute requête qui modifie (POST, PUT, DELETE) porte l'en-tête X-CSRFToken
//   (valeur du cookie csrftoken, posé par /api/auth/me/) ; sans lui, Django répond 403.
//   Erreurs : { "error": "message en français", "code": "code_stable", "params": {…}, "fields"?: { champ: message },
//             "field_codes"?: { champ: code } } avec le code 400, 404, 429 (trop rapproché) ou 502.
//   Le message affiché est traduit à partir de `code` (i18n, rubrique apiErrors) ; code inconnu : le message du serveur.

import { i18n, t } from '../i18n/index.js'

/** Message d'une erreur du serveur dans la langue active : traduit d'après son code, sinon le texte reçu. */
export function apiMessage(code, params = {}, fallback = '') {
  return code && i18n.global.te(`apiErrors.${code}`) ? t(`apiErrors.${code}`, params ?? {}) : fallback
}

/** Erreurs par champ d'un formulaire, traduites : { champ: message }. `labelOf(champ)` donne le nom du champ. */
function fieldMessages(fields = {}, codes = {}, labelOf = (field) => field) {
  return Object.fromEntries(
    Object.entries(fields).map(([field, message]) => {
      const code = codes?.[field]
      return [field, code ? apiMessage(`fields.${code}`, { label: labelOf(field) }, message) : message]
    }),
  )
}

export class ApiError extends Error {
  constructor(message, status = 0, fields = {}, code = '') {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = fields // erreurs par champ d'un formulaire (code 400), déjà traduites
  }
}

/** Jeton CSRF de Django (cookie csrftoken, lisible par le site). */
function csrfToken() {
  const match = typeof document !== 'undefined' ? document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/) : null
  return match ? decodeURIComponent(match[1]) : ''
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

// Session finie (401), accès retiré (403 email_not_allowed) ou compte bloqué (403 account_blocked) : page de connexion,
// puis sur la page en cours une fois reconnecté. Rien à faire si on y est déjà.
const LOGIN_CODES = new Set(['login_required', 'email_not_allowed', 'account_blocked'])
// Membre sur une page réservée à l'accès complet (402) : page d'abonnement, puis retour sur la page en cours.
function goToSubscription() {
  const { pathname, search } = window.location
  if (pathname === '/abonnement') return
  window.location.assign(`/abonnement?next=${encodeURIComponent(`${pathname}${search}`)}`)
}

function goToLogin(code) {
  const { pathname, search } = window.location
  if (pathname === '/newpage') return
  const next = encodeURIComponent(`${pathname}${search}`)
  window.location.assign(code === 'login_required' ? `/newpage?next=${next}` : `/newpage?error=${code}`)
}

/**
 * @param {string} url
 * @param {RequestInit & { fieldLabel?: (field: string) => string }} [init] options de fetch ; `fieldLabel(champ)` :
 *   nom affiché d'un champ de formulaire, pour traduire les erreurs par champ
 */
async function request(url, { fieldLabel, ...options } = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const csrf = SAFE_METHODS.has(method) ? {} : { 'X-CSRFToken': csrfToken() }
  let response
  try {
    response = await fetch(url, {
      credentials: 'same-origin', // cookie de session
      ...options,
      headers: { Accept: 'application/json', ...csrf, ...(options.headers || {}) },
    })
  } catch {
    throw new ApiError(t('apiErrors.unreachable'), 0)
  }

  let body = null
  try {
    body = await response.json()
  } catch {
    // réponse non JSON : on garde le code HTTP
  }

  if (!response.ok) {
    if (LOGIN_CODES.has(body?.code) && typeof window !== 'undefined') goToLogin(body.code)
    if (body?.code === 'subscription_required' && typeof window !== 'undefined') goToSubscription()
    const fallback = body?.error || t('apiErrors.http', { status: response.status })
    throw new ApiError(
      apiMessage(body?.code, body?.params, fallback),
      response.status,
      fieldMessages(body?.fields, body?.field_codes, fieldLabel),
      body?.code ?? '',
    )
  }
  if (body === null) {
    throw new ApiError(t('apiErrors.notJson'), response.status)
  }
  return body
}

export const listTables = () => request('/api/data/')

// currency : devise d'affichage (lib/displayCurrency.js) ; absente = montants en euros.
// projection : history avec en plus le mois prochain, tiré de portfolio (graphiques de Flow).
// raw : cellules telles que la feuille les donne (page GoogleSheet) ; sinon lignes lues par googlesheet/schema.py.
export function getTable(name, currency = '', options = {}) {
  return request(`/api/data/${encodeURIComponent(name)}/${tableQuery(currency, options)}`)
}

/** Même réponse que getTable, sur la feuille de démo du profil `profile` (lib/demo.js). */
export function getDemoTable(profile, name, currency = '', options = {}) {
  return request(`/api/demo/${encodeURIComponent(profile)}/data/${encodeURIComponent(name)}/${tableQuery(currency, options)}`)
}

/** « ?currency=…&projection=1&values=raw », ou '' sans option. */
function tableQuery(currency = '', { projection = false, raw = false } = {}) {
  const query = new URLSearchParams()
  if (currency) query.set('currency', currency)
  if (projection) query.set('projection', '1')
  if (raw) query.set('values', 'raw')
  const search = query.toString()
  return search ? `?${search}` : ''
}

// Profils des feuilles de démo, avec leurs montants et leur répartition (page GoogleSheet > Demo)
export const listDemoProfiles = () => request('/api/demo/')

// Devises proposées pour l'affichage, avec leur dernier taux : { date, currencies: [{ code, rate }] }
export const getCurrencies = () => request('/api/fx/currencies/')

/** Cours des ETF de comparaison de la page Performance, dans `currency`, depuis `from` (lib/benchmarks.js). */
export const getBenchmarks = ({ ids, currency, from }) =>
  request(`/api/benchmarks/?${new URLSearchParams({ ids: ids.join(','), currency, from })}`)

/** Prix d'une unité de chaque actif de « Patrimoine par devise », dans `currency`, depuis `from` (lib/assetPrices.js). */
export const getAssetPrices = ({ ids, currency, from }) =>
  request(`/api/benchmarks/assets/?${new URLSearchParams({ ids: ids.join(','), currency, from })}`)

/** Indices connus (MSCI World, S&P 500…) et leur composition par pays et par secteur (page Strategy, lib/funds.js). */
export const getFunds = () => request('/api/funds/')

/** Investisseurs légendaires, page Explore > Allocation > Legends (backend/legends) : { investors, updated, error }. */
export const getLegends = () => request('/api/legends/')

/** Indicateurs de la rubrique Macro (backend/macro) : { series, sources, error }. */
/** Marchés de la page Macro > Markets : { markets: [{ key, symbol, kind, zone, currency, daily, weekly }], error }. */
export const getMacroMarkets = () => request('/api/macro/markets/')

export const getMacro = (series) => request(`/api/macro/?${new URLSearchParams({ series: series.join(',') })}`)
/** Relit chez iShares la composition des indices : même réponse que getFunds, avec `error` et `errors` par indice. */
export const refreshFunds = () => request('/api/funds/refresh/', { method: 'POST' })

export const syncAll = () => request('/api/data/sync/', { method: 'POST' })

/** Relevé du mois (GoogleSheet > Monthly copy) : aperçu de la copie de portfolio à la suite de history, rien d'écrit. */
export const previewHistoryCopy = () => request('/api/data/history-copy/')

/** Copie portfolio (sans la colonne A, valeurs seulement) à la suite de history, dans la feuille Google. */
export const runHistoryCopy = ({ rows, confirmDuplicate = false }) =>
  request('/api/data/history-copy/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rows, confirm_duplicate: confirmDuplicate }),
  })

export const getSheetConfig = () => request('/api/sheet-config/')

export const saveSheetConfig = (values) =>
  request('/api/sheet-config/', {
    fieldLabel: (field) => t(`sheetSettings.fields.${field}`),
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(values),
  })

export const resetSheetConfig = () => request('/api/sheet-config/', { method: 'DELETE' })

/** Taille maximale d'un fichier Excel importé (backend : services.EXCEL_MAX_BYTES). */
export const EXCEL_MAX_BYTES = 10 * 1024 * 1024

// Mode 3 : envoie le fichier Excel choisi sur l'ordinateur ; le serveur le garde et lit tout de suite ses onglets.
// Pas de Content-Type : le navigateur pose celui du formulaire (multipart, avec sa limite).
export function uploadExcel(file) {
  const body = new FormData()
  body.append('file', file)
  return request('/api/sheet-config/excel/', { method: 'POST', body })
}

// Onglets du document (lien public, compte Google ou fichier Excel importé) : { mode, tabs: [noms], selected: [noms] }
export const getSheetTabs = () => request('/api/sheet-config/tabs/')

// Enregistre seulement la liste des onglets à synchroniser ("portfolio, budget") ; renvoie la configuration
export const saveSyncTabs = (syncTabs) =>
  request('/api/sheet-config/tabs/', {
    fieldLabel: (field) => t(`sheetSettings.fields.${field}`),
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sync_tabs: syncTabs }),
  })

// Profil gardé en base : celui du compte connecté (réglages retrouvés sur tous ses appareils)
export const getProfile = () => request('/api/profile/')

// Page Admin du propriétaire (lecture seule) : synthèse, puis comptes page par page.
// sort : email, created ou last_seen, précédé de « - » pour l'ordre inverse.
export const getOwnerSummary = () => request('/api/owner/summary/')
export function getOwnerAccounts({ page = 1, pageSize = 25, q = '', sort = 'email' } = {}) {
  const query = new URLSearchParams({ page: String(page), page_size: String(pageSize), sort })
  if (q) query.set('q', q)
  return request(`/api/owner/accounts/?${query}`)
}

// Graphiques de Charts masqués pour tous (rubrique Visibility, propriétaire seulement) : renvoie { hidden }
export const saveHiddenCharts = (hidden) =>
  request('/api/owner/charts/', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ hidden }),
  })

/** Plus bas et plus haut cours en euros de lignes de ta feuille : [{ key, from, to }] -> { ranges, pending } (page Taxes). */
export const getPriceRanges = (lines) =>
  request('/api/price-ranges/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lines }),
  })

// Enregistre les réglages envoyés sur le profil (celui du compte connecté, sinon celui du site) ; les autres ne
// changent pas. Renvoie le profil enregistré. Appelé par lib/profileSetting.js, un réglage à la fois.
export const saveProfile = (partial) =>
  request('/api/profile/', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(partial),
  })

// Connexion (session Django, compte Google)
export const getSession = () => request('/api/auth/me/')

export const logoutSession = () => request('/api/auth/logout/', { method: 'POST' })

// Abonnement Stripe (backend/billing) : adresse de la page de paiement ou du portail client, à ouvrir
export const startCheckout = () => request('/api/billing/checkout/', { method: 'POST' })
// flow 'cancel' : directement l'écran de résiliation de l'abonnement
export const openBillingPortal = (flow = '') =>
  request('/api/billing/portal/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(flow ? { flow } : {}),
  })

// Mode 3 de la page GoogleSheet : jeton court pour le sélecteur de Google, retrait de l'accès
export const getPickerToken = () => request('/api/auth/google/picker-token/')

export const revokeGoogleDrive = () => request('/api/auth/google/drive/revoke/', { method: 'POST' })

/** Autorise l'accès aux feuilles choisies (navigation vers Google, retour sur `next`). */
export const googleDriveStartUrl = (next) => `/api/auth/google/drive/start/?next=${encodeURIComponent(next)}`
