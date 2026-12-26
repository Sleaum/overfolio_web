// Ton plan : les huit informations que toutes les pages de Plan partagent (montant visé, date,
// versement mensuel, rendement, inflation, taux de retrait, départ, portefeuille testé). Une seule lecture pour tout le
// site : ce que tu as réglé (lib/goal.js, sur ton compte), sinon ta feuille, sinon une valeur par défaut, la même partout.
//
// - Tout est en monnaie d'aujourd'hui : le montant visé garde son pouvoir d'achat, et le versement suit l'inflation. Le
//   calcul prend donc le rendement réel, (1 + rendement) / (1 + inflation) − 1 (realRate de lib/fire.js).
// - Départ : ton patrimoine financier net (sans ta résidence ni ta voiture, lib/usageWealth.js ; dettes déduites).
// - Montant, date et versement sont liés : celui que tu laisses vide (`solve`) se calcule avec les deux autres.
// - Un essai change une ou plusieurs valeurs sur une seule page, sans toucher au plan (composables/usePlan.js).
// Fonctions pures, testées dans tests/plan.test.js ; `unit` (monnaie d'aujourd'hui ou courante) est un choix du navigateur.

import { ref } from 'vue'
import { addMonths, monthsBetween } from './dates.js'
import { MAX_YEARS, monthsTo, realRate } from './fire.js'
import { GOAL_LIMITS, SOLVABLE, goalFor } from './goal.js'
import { readPreference, writePreference } from './preferences.js'

/** Valeurs d'un champ vide, les mêmes sur toutes les pages (rendement, inflation et retrait en % ; horizon en années). */
export const PLAN_DEFAULTS = { rate: 5, inflation: 2, withdrawalRate: 4, source: 'today', years: 15 }

/** Les huit champs du panneau, dans l'ordre. */
export const PLAN_FIELDS = ['amount', 'date', 'monthly', 'rate', 'inflation', 'withdrawalRate', 'start', 'source']

/* ---------- Unité d'affichage des projections ---------- */

export const PLAN_UNITS = ['real', 'nominal']

/** Projections affichées en monnaie d'aujourd'hui ('real', par défaut) ou courante ('nominal'). */
export const planUnit = ref(PLAN_UNITS.includes(readPreference('planUnit')) ? readPreference('planUnit') : 'real')

export function setPlanUnit(unit) {
  if (!PLAN_UNITS.includes(unit)) return
  planUnit.value = unit
  writePreference('planUnit', unit === 'real' ? null : unit)
}

/** Hausse des prix après `months` mois : 1,22 après 10 ans à 2 % par an. */
export const priceLevel = (inflation, months) => (1 + (Number(inflation) || 0) / 100) ** (months / 12)

/* ---------- Le champ laissé vide ---------- */

const monthlyRate = (rate) => (1 + rate / 100) ** (1 / 12) - 1

// Plusieurs actifs (`mix` : [{ weight, share, rate }]) : chacun grandit à son rendement, avec sa part du départ et des
// versements ; sans lui, un seul au rendement `rate`
const buckets = (rate, mix) => (mix?.length ? mix : [{ weight: 1, share: 1, rate }])

/** Ce que devient 1 placé au départ, et ce que donne 1 par mois, après `months` mois. */
function factors(rate, mix, months) {
  let start = 0
  let monthly = 0
  for (const bucket of buckets(rate, mix)) {
    const r = monthlyRate(bucket.rate)
    const growth = (1 + r) ** months
    start += bucket.weight * growth
    monthly += bucket.share * (Math.abs(r) < 1e-12 ? months : (growth - 1) / r)
  }
  return { start, monthly }
}

/** Ce que donnent `start` et `monthly` par mois après `months` mois, au rendement `rate` (% par an, réel ici) ou `mix`. */
export function futureValue({ start, monthly, rate, months, mix = null }) {
  const factor = factors(rate, mix, months)
  return start * factor.start + monthly * factor.monthly
}

/** Versement mensuel qu'il faut pour aller de `start` à `amount` en `months` mois ; 0 si le départ y suffit seul. */
export function neededMonthly({ start, amount, rate, months, mix = null }) {
  if (!(months > 0)) return 0
  const factor = factors(rate, mix, months)
  return Math.max(0, (amount - start * factor.start) / factor.monthly)
}

/** Mois pour atteindre `target` avec plusieurs actifs ; null au-delà de MAX_YEARS. */
function mixMonthsTo({ start, target, monthly, mix }) {
  if (start >= target) return 0
  const values = mix.map((bucket) => ({ value: start * bucket.weight, share: bucket.share, growth: 1 + monthlyRate(bucket.rate) }))
  for (let month = 1; month <= MAX_YEARS * 12; month += 1) {
    let total = 0
    for (const bucket of values) {
      bucket.value = bucket.value * bucket.growth + monthly * bucket.share
      total += bucket.value
    }
    if (total >= target) return month
  }
  return null
}

/* ---------- Le plan complet ---------- */

const finite = (...values) => values.find((value) => typeof value === 'number' && Number.isFinite(value))

/**
 * Le plan en vigueur.
 * @param {object} o
 * @param {object} o.goal ce que tu as réglé (profil, plus un éventuel essai : mergeGoal)
 * @param {object} [o.legacy] anciens réglages d'une seule page, lus en secours : { inflation, withdrawalRate, monthly, date }
 * @param {string} o.currency devise d'affichage
 * @param {object} o.sheet ta feuille : { start: patrimoine financier net | null, average: versement moyen de inout | null,
 *   goal: { iso, amount } prochaine ligne d'objectif de history | null, rate: rendement moyen net de frais | null,
 *   mix: tes actifs [{ weight, share, rate }] pour le calcul du champ vide | null }
 * @param {string} o.from date des positions (AAAA-MM-JJ)
 * Renvoie { amount, date, monthly, rate, inflation, withdrawalRate, start, source, real (rendement réel en %), months,
 *   solved ('amount', 'date', 'monthly' ou null), unreachable (date cherchée au-delà de 100 ans : date null), origin :
 *   d'où vient chaque valeur ('mine', 'sheet', 'solved', 'default') }.
 */
export function resolvePlan({ goal = {}, legacy = {}, currency = 'EUR', sheet = {}, from }) {
  const mine = goalFor(goal, currency)
  const origin = {}
  const pick = (key, own, fromSheet, fallback) => {
    if (own !== null && own !== undefined) {
      origin[key] = 'mine'
      return own
    }
    const hasSheet = fromSheet !== null && fromSheet !== undefined
    origin[key] = hasSheet ? 'sheet' : 'default'
    return hasSheet ? fromSheet : fallback
  }
  const future = (iso) => (iso && iso > from ? iso : null)

  // Le rendement moyen ne se saisit plus : il vient de tes hypothèses de marché (lib/market.js)
  const rate = pick('rate', null, sheet.rate, PLAN_DEFAULTS.rate)
  const inflation = pick('inflation', finite(goal.inflation, legacy.inflation), null, PLAN_DEFAULTS.inflation)
  const withdrawalRate = pick('withdrawalRate', finite(goal.withdrawalRate, legacy.withdrawalRate), null, PLAN_DEFAULTS.withdrawalRate)
  const source = pick('source', goal.source, null, PLAN_DEFAULTS.source)
  const start = Math.max(0, Math.round(pick('start', mine.start, sheet.start, 0)))
  let monthly = Math.round(pick('monthly', mine.monthly ?? legacy.monthly, sheet.average, 0))
  let date = pick('date', future(mine.iso) ?? future(legacy.date), sheet.goal?.iso, `${Number(from.slice(0, 4)) + PLAN_DEFAULTS.years}${from.slice(4)}`)
  // Une ligne d'objectif de history est en monnaie de sa date : ramenée à aujourd'hui
  const sheetAmount = sheet.goal ? sheet.goal.amount / priceLevel(inflation, monthsBetween(from, sheet.goal.iso)) : null
  let amount = pick('amount', mine.amount, sheetAmount, null)
  if (amount !== null) amount = Math.round(amount)

  // Sans montant visé nulle part, c'est lui qui se calcule : ce que ton versement donnera à la date
  let solved = SOLVABLE.includes(goal.solve) ? goal.solve : null
  if (amount === null && solved !== 'amount') solved = 'amount'

  const real = realRate(rate, inflation)
  const mix = sheet.mix?.length ? sheet.mix.map((bucket) => ({ weight: bucket.weight, share: bucket.share, rate: realRate(bucket.rate, inflation) })) : null
  let unreachable = false
  if (solved === 'amount') {
    amount = Math.round(Math.max(0, futureValue({ start, monthly, rate: real, mix, months: monthsBetween(from, date) })))
  } else if (solved === 'monthly') {
    monthly = Math.ceil(neededMonthly({ start, amount, rate: real, mix, months: monthsBetween(from, date) }))
  } else if (solved === 'date') {
    const months = mix ? mixMonthsTo({ start, target: amount, monthly, mix }) : monthsTo({ start, target: amount, monthly, rate: real })
    unreachable = months === null
    date = unreachable ? null : addMonths(from, months)
  }
  if (solved) origin[solved] = 'solved'

  const months = date ? Math.max(0, monthsBetween(from, date)) : 0
  return { amount, date, monthly, rate, inflation, withdrawalRate, start, source, real, months, solved, unreachable, origin }
}

/**
 * Changement à enregistrer quand tu donnes la valeur `value` au champ `key` (null : champ vidé) ; `goal` et `plan` : les
 * réglages et le plan en vigueur. Vider le montant, la date ou le versement le fait calculer ; celui qui se calculait
 * jusque-là garde alors sa dernière valeur. Vider un autre champ revient à ta feuille ou à la valeur par défaut.
 */
export function planPatch(goal, plan, key, value) {
  if (!SOLVABLE.includes(key)) return { [key]: value }
  if (value !== null) return { [key]: value, ...(plan.solved === key ? { solve: null } : {}) }
  const frozen = plan.solved && plan.solved !== key ? { [plan.solved]: plan[plan.solved] } : {}
  // Le montant doit être connu pour chercher une date ou un versement
  const amount = key !== 'amount' && !('amount' in frozen) ? { amount: plan.amount } : {}
  return { ...amount, ...frozen, [key]: null, solve: key }
}

/** Texte d'un champ -> nombre arrondi au pas et borné (GOAL_LIMITS), ou null si le champ est vide ou illisible. */
export function parsePlanNumber(key, raw, step = 1) {
  const text = String(raw ?? '')
    .trim()
    .replace(',', '.')
  const value = Number(text)
  if (text === '' || !Number.isFinite(value)) return null
  const { min, max } = GOAL_LIMITS[key]
  const rounded = Math.round(Math.round(value / step) * step * 1e6) / 1e6
  return Math.min(max, Math.max(min, rounded))
}
