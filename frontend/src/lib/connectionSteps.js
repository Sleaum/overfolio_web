// Suivi des étapes de la page GoogleSheet › Connection (components/ConnectionSteps.vue, sous le menu de gauche de views/SheetLayout.vue) :
// 1. mode de connexion, 2. feuille choisie (ou fichier Excel importé), 3. onglets, 4. actualisation (onglets en base,
// chargés aujourd'hui : un chargement d'un jour d'avant n'est plus à jour).
// Fonction pure : testable sans navigateur. Chaque étape est « done » (faite), « current » (la première pas faite) ou
// « todo » ; une étape n'est faite que si celles d'avant le sont.

/** Noms des étapes, dans l'ordre ; ancres des blocs de la page (id des sections). */
export const CONNECTION_STEPS = [
  { key: 'mode', anchor: 'etape-mode' },
  { key: 'file', anchor: 'etape-fichier' },
  { key: 'tabs', anchor: 'etape-onglets' },
  { key: 'refresh', anchor: 'etape-actualisation' },
]

/** Id de l'emplacement sous le menu de gauche de GoogleSheet (SheetLayout.vue) où la page Connection met le suivi. */
export const STEPS_SLOT = 'googlesheet-etapes'

/** Clé du titre d'une étape : l'étape 2 s'appelle « Fichier importé » en mode Excel. */
export function stepTitleKey(step) {
  if (step.key === 'file' && step.info?.method === 'excel') return 'connectionSteps.steps.fileExcel.title'
  return `connectionSteps.steps.${step.key}.title`
}

const time = (iso) => (iso ? Date.parse(iso) : NaN)

/** Même jour du calendrier, à l'heure du navigateur (22 h 21 hier n'est pas aujourd'hui). */
export function sameDay(a, b) {
  const x = new Date(a)
  const y = new Date(b)
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate()
}

/**
 * options : { config, method, tabs, tables, now }
 * - config : paramètres renvoyés par GET /api/sheet-config/ ({ mode, values, excel, updated_at }) ou null ;
 * - method : mode choisi dans le formulaire (public_link, google, excel), même pas encore enregistré ;
 * - tabs : onglets à synchroniser ; tables : onglets en base ([{ name, row_count, synced_at }]) ;
 * - now : l'heure qu'il est (Date ou ISO ; par défaut maintenant) : l'actualisation n'est faite que si chaque onglet a
 *   été chargé ce jour-là.
 * Renvoie { steps: [{ key, anchor, status, info }], done, method } ; `info` sert au résumé de chaque étape :
 * mode, nom de la feuille ou du fichier, nombre d'onglets, date du dernier chargement, et `reason` quand une étape
 * n'est pas faite pour une raison précise (connectionSteps.reasons.<reason>) :
 * - mode : googleUnavailable (Drive sans réglages Google sur ce serveur) ;
 * - file : googleSignIn (pas connecté), googleAuthorize (accès à accorder), googleRevoked (feuille enregistrée mais
 *   accès retiré), excelMissing (mode Excel enregistré, fichier plus gardé par le serveur) ;
 * - refresh : otherDocument (des onglets en base viennent d'une autre feuille ou d'un autre fichier), stale (tout est en
 *   base, mais chargé un jour d'avant : `date` est alors le plus ancien chargement).
 * Les tables d'un autre document se reconnaissent à `current: false` (GET /api/data/), pas à leur date : réenregistrer
 * la même feuille ou les mêmes onglets ne demande pas d'actualiser.
 */
export function connectionSteps({ config, method, tabs = [], tables = [], now = new Date() }) {
  const saved = config?.mode && config.mode !== 'none' ? config.mode : null
  const chosen = method || saved
  const google = config?.google ?? {}
  const inBase = new Map(tables.map((table) => [table.name, table]))
  // Onglets de la liste en base et lus dans le document configuré (`current` de GET /api/data/ ; absent : à jour)
  const fresh = tabs.map((name) => inBase.get(name)).filter((table) => table?.synced_at && table.current !== false)
  const fromOther = tabs.some((name) => inBase.get(name)?.current === false)
  const lastSync = fresh.length ? fresh.map((table) => table.synced_at).reduce((a, b) => (time(a) > time(b) ? a : b)) : null
  const firstSync = fresh.length ? fresh.map((table) => table.synced_at).reduce((a, b) => (time(a) < time(b) ? a : b)) : null
  // Tout est en base, mais pas chargé aujourd'hui : plus à jour
  const stale = tabs.length > 0 && fresh.length === tabs.length && !sameDay(firstSync, now)

  const name = saved === 'excel' ? config?.excel?.name || config?.values?.doc_name : config?.values?.doc_name || config?.values?.sheet_id

  // Mode : choisi, et utilisable sur ce serveur (le Drive demande les réglages Google du serveur)
  const modeReason = chosen === 'google' && config && google.available === false ? 'googleUnavailable' : ''
  // Feuille ou fichier : enregistré dans le mode choisi, et encore lisible
  const fileReason = (() => {
    if (modeReason) return '' // le mode est à changer d'abord
    if (chosen === 'google') {
      if (!google.signed_in) return 'googleSignIn'
      if (!google.authorized) return saved === 'google' ? 'googleRevoked' : 'googleAuthorize'
    }
    if (chosen === 'excel' && saved === 'excel' && !config?.excel) return 'excelMissing'
    return ''
  })()
  const checks = {
    mode: !!chosen && !modeReason,
    // La feuille enregistrée doit correspondre au mode choisi (passer du lien au fichier Excel : à refaire)
    file: !!saved && saved === chosen && !fileReason,
    tabs: tabs.length > 0,
    // Tous les onglets de la liste en base, lus dans le document configuré (pas dans une ancienne feuille), aujourd'hui
    refresh: tabs.length > 0 && fresh.length === tabs.length && !stale,
  }
  const info = {
    mode: { method: chosen, reason: modeReason },
    file: { method: chosen, name: name || '', reason: fileReason },
    tabs: { count: tabs.length },
    refresh: {
      count: fresh.length,
      total: tabs.length,
      date: stale ? firstSync : lastSync,
      reason: fromOther ? 'otherDocument' : stale ? 'stale' : '',
    },
  }

  let blocked = false
  const steps = CONNECTION_STEPS.map((step) => {
    const ok = !blocked && checks[step.key]
    const status = ok ? 'done' : blocked ? 'todo' : 'current'
    if (!ok) blocked = true
    return { ...step, status, info: info[step.key] }
  })
  return { steps, done: steps.filter((step) => step.status === 'done').length, method: chosen }
}
