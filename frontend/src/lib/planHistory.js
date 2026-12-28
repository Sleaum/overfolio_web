// Ce que tu viens de changer dans ton plan, pour l'annuler (components/plan/PlanUndo.vue). Chaque changement est déjà
// enregistré : l'annuler enregistre la valeur d'avant.
//
// - Les réglages du plan y passent par l'option `record` de lib/profileSetting.js (goal, fire, model_target, market,
//   estate) et par saveSimulationSetting de lib/monteCarloSettings.js.
// - Un geste = un changement : ce qui change dans le même instant (plusieurs réglages) s'annule ensemble, et un curseur
//   déplacé (même valeur, changements rapprochés) ne compte qu'une fois.
// - Gardé le temps de la visite (LIMIT changements) ; vidé quand le profil est relu (connexion, déconnexion).
// Testé dans tests/planHistory.test.js.

import { computed, ref, shallowRef } from 'vue'

const LIMIT = 50
/** Deux changements de la même valeur plus proches que cela (ms) n'en font qu'un. */
const MERGE_DELAY = 1000

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** Carte de Your plan de chaque valeur (planBar.groups, `target` : ta cible). */
const GROUPS = {
  goal: { amount: 'savings', date: 'savings', start: 'savings', monthly: 'savings', source: 'portfolio', inflation: 'assumptions', rate: 'assumptions', withdrawalRate: 'lifestyle', solve: 'savings' },
  fire: { expenses: 'lifestyle', withdrawalRate: 'lifestyle', inflation: 'assumptions' },
  model_target: { monthlyEnd: 'savings', monthly: 'savings', split: 'savings', withdrawalStart: 'lifestyle', lastAge: 'lifestyle' },
}
const OTHERS = { fire: 'you', model_target: 'target', market: 'assumptions', estate: 'lifestyle', simulation: 'savings' }

/** Valeurs qui diffèrent entre deux réglages : chemins (« types.or »), dans l'ordre. */
function changedPaths(before, after, prefix = '') {
  const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
  const a = isObject(before) ? before : {}
  const b = isObject(after) ? after : {}
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((key) => {
    if (same(a[key], b[key])) return []
    return isObject(a[key]) || isObject(b[key]) ? changedPaths(a[key], b[key], `${prefix}${key}.`) : [`${prefix}${key}`]
  })
}

/** Carte de Your plan où se trouve ce qui a changé. */
export function groupOf(field, before, after) {
  const keys = Object.keys(GROUPS.goal)
  const rank = (key) => (keys.includes(key) ? keys.indexOf(key) : 0)
  const changed = changedPaths(before, after).map((path) => path.split('.')[0]).filter((key) => key !== 'currency')
  const [first] = changed.sort((x, y) => rank(x) - rank(y))
  return GROUPS[field]?.[first] ?? OTHERS[field] ?? 'savings'
}

/** Changements, le plus ancien d'abord : [{ group, signature, at, parts: [{ field, before, read, restore }] }]. */
const entries = shallowRef([])
const pending = ref(0)
/** Ce que dit la barre : '' (rien), 'saved', 'undone' ou 'failed' ; `group` : la carte concernée. */
const last = shallowRef({ status: '', group: '' })

export const undoCount = computed(() => entries.value.length)
export const planStatus = computed(() => (pending.value ? { status: 'saving', group: last.value.group } : last.value))

let batch = null // changement en cours : tout ce qui arrive dans le même instant
let undoing = false

const signatureOf = (field, before, after) => `${field}:${changedPaths(before, after).join(',')}`

/** Changement refusé par le serveur : il n'est plus à annuler ; le suivant du même réglage remonte jusqu'à avant lui. */
function forget(entry, part) {
  entry.parts = entry.parts.filter((item) => item !== part)
  const next = entries.value.slice(entries.value.indexOf(entry) + 1).flatMap((item) => item.parts).find((item) => item.field === part.field)
  if (next) next.before = part.before
  entries.value = entries.value.filter((item) => item.parts.some((one) => !same(one.before, one.read())))
}

/**
 * Un réglage du plan vient de changer.
 * @param {object} change
 * @param {string} change.field nom du réglage
 * @param {*} change.before valeur d'avant
 * @param {*} change.after valeur choisie
 * @param {() => *} change.read valeur en vigueur
 * @param {(value: *) => Promise<boolean>} change.restore remet une valeur (et l'enregistre)
 * @param {Promise<boolean>} change.done vrai une fois enregistré, faux si c'est refusé
 */
export function recordChange({ field, before, after, read, restore, done }) {
  if (undoing) return
  const now = Date.now()
  const signature = signatureOf(field, before, after)
  const previous = entries.value[entries.value.length - 1]
  const part = { field, before, read, restore }
  let entry = batch
  if (entry) {
    const known = entry.parts.find((item) => item.field === field)
    if (!known) entry.parts.push(part)
    entry.signature += `|${signature}`
  } else if (previous?.signature === signature && now - previous.at < MERGE_DELAY) {
    entry = previous
    entry.at = now
  } else {
    entry = { group: groupOf(field, before, after), signature, at: now, parts: [part] }
    entries.value = [...entries.value, entry].slice(-LIMIT)
    batch = entry
    queueMicrotask(() => (batch = null))
  }
  const kept = entry.parts.find((item) => item.field === field)
  last.value = { status: 'saved', group: entry.group }
  pending.value += 1
  done.then((ok) => {
    pending.value -= 1
    if (ok) return
    if (kept) forget(entry, kept)
    last.value = { status: 'failed', group: entry.group }
  })
}

/** Annule le dernier changement et enregistre les valeurs d'avant ; false si c'est refusé (il reste à annuler). */
export async function undoLast() {
  const entry = entries.value[entries.value.length - 1]
  if (!entry || pending.value) return false
  entries.value = entries.value.slice(0, -1)
  last.value = { status: 'undone', group: entry.group }
  pending.value += 1
  undoing = true
  const saves = entry.parts.map((part) => part.restore(part.before))
  undoing = false
  const ok = (await Promise.all(saves)).every(Boolean)
  pending.value -= 1
  if (!ok) {
    entries.value = [...entries.value, entry]
    last.value = { status: 'failed', group: entry.group }
  }
  return ok
}

/** Ferme la barre jusqu'au prochain changement. */
export function hideStatus() {
  last.value = { status: '', group: '' }
}

/** Oublie tout : le profil vient d'être relu. */
export function clearHistory() {
  entries.value = []
  hideStatus()
}
