// Ton plan : les informations que toutes les pages de Plan partagent (versement mensuel, rendement, inflation, taux de
// retrait, départ, portefeuille testé, et l'objectif : date et montant du début de la phase Consommation). Une seule lecture pour tout le
// site : ce que tu as réglé (lib/goal.js, sur ton compte), sinon ta feuille, sinon une valeur par défaut, la même partout.
//
// - Tout est en monnaie d'aujourd'hui : le versement et les dépenses suivent l'inflation. Le
//   calcul prend donc le rendement réel, (1 + rendement) / (1 + inflation) − 1 (realRate de lib/fire.js).
// - Départ : ton patrimoine financier net (sans ta résidence ni ta voiture, lib/usageWealth.js ; dettes déduites).
// - L'objectif ne se saisit pas : la date est celle où commence la phase Consommation (la retraite, ou les retraits s'ils
//   commencent après), le montant est ton patrimoine à ce moment, versements et retraits d'ici là compris.
// Fonctions pures, testées dans tests/plan.test.js ; `unit` (monnaie d'aujourd'hui ou courante) est un choix du navigateur.

import { ref } from 'vue'
import { addMonths, monthsBetween } from './dates.js'
import { realRate } from './fire.js'
import { GOAL_LIMITS, goalFor } from './goal.js'
import { lifeDates, retirement } from './lifePlan.js'
import { readPreference, writePreference } from './preferences.js'
import { monthlyFlows, projectTotals } from './target.js'

/** Valeurs d'un champ vide, les mêmes sur toutes les pages (rendement, inflation et retrait en % ; horizon en années). */
export const PLAN_DEFAULTS = { rate: 5, inflation: 2, withdrawalRate: 4, source: 'today', years: 15 }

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

/* ---------- Le plan complet ---------- */

const finite = (...values) => values.find((value) => typeof value === 'number' && Number.isFinite(value))

/**
 * Le plan en vigueur.
 * @param {object} o
 * @param {object} o.goal ce que tu as réglé (profil)
 * @param {object} [o.legacy] anciens réglages d'une seule page, lus en secours : { inflation, withdrawalRate, monthly }
 * @param {string} o.currency devise d'affichage
 * @param {object} o.sheet ta feuille : { start: patrimoine financier net | null, average: versement moyen de inout | null,
 *   rate: rendement moyen net de frais | null, mix: tes actifs [{ weight, share, rate }] | null }
 * @param {string} o.from date des positions (AAAA-MM-JJ)
 * @param {number} [o.thisYear] année en cours
 * @param {{ target?: object, fire?: object, need?: number }} [o.life] ta cible (fin des versements, début des retraits),
 *   ta retraite (lib/fireSettings.js) et tes dépenses par an
 * Renvoie { monthly, rate, inflation, withdrawalRate, start, source, real (rendement réel en %), dates (lifeDates),
 *   retired (retirement), need, date et amount (début de la phase Consommation, et ton patrimoine à ce moment, en monnaie
 *   d'aujourd'hui), months (jusqu'à cette date ; 0 si elle est passée), flows (versements et retraits de chaque mois de la
 *   projection, monthlyFlows), origin : d'où vient chaque valeur ('mine', 'sheet', 'default') }.
 */
export function resolvePlan({ goal = {}, legacy = {}, currency = 'EUR', sheet = {}, from, thisYear = Number(from.slice(0, 4)), life = {} }) {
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

  // Le rendement moyen ne se saisit plus : il vient de tes hypothèses de marché (lib/market.js)
  const rate = pick('rate', null, sheet.rate, PLAN_DEFAULTS.rate)
  const inflation = pick('inflation', finite(goal.inflation, legacy.inflation), null, PLAN_DEFAULTS.inflation)
  const withdrawalRate = pick('withdrawalRate', finite(goal.withdrawalRate, legacy.withdrawalRate), null, PLAN_DEFAULTS.withdrawalRate)
  const source = pick('source', goal.source, null, PLAN_DEFAULTS.source)
  const start = Math.max(0, Math.round(pick('start', mine.start, sheet.start, 0)))
  const monthly = Math.round(pick('monthly', mine.monthly ?? legacy.monthly, sheet.average, 0))
  const real = realRate(rate, inflation)

  // Date et montant : le début de la phase Consommation du graphique de Your plan
  const retired = retirement(life.fire)
  const need = Math.max(0, life.need ?? 0)
  const dates = lifeDates({ target: life.target, retirementYear: retired.year, birthYear: life.fire?.birthYear ?? null, defaultStart: thisYear + PLAN_DEFAULTS.years, thisYear })
  origin.date = retired.year !== null || (life.target?.withdrawalStart ?? null) !== null ? 'mine' : 'default'
  const options = {
    monthly,
    monthlyEnd: dates.monthlyEnd,
    withdrawal: need,
    withdrawalStart: dates.withdrawalStart,
    withdrawalGrowth: 0,
    indexed: true,
    pension: retired.monthly * 12,
    pensionStart: retired.year,
    fromYear: thisYear,
    start: from,
  }
  // Ton patrimoine au 1er janvier : celui de la fin de l'année d'avant
  const eve = `${dates.consumption - 1}-12-31`
  const months = Math.max(0, monthsBetween(from, eve))
  const mix = sheet.mix?.length ? sheet.mix.map((bucket) => ({ weight: bucket.weight, share: bucket.share, rate: realRate(bucket.rate, inflation) })) : null
  const path = projectTotals({ today: start, rate: real, mix, ...options, toYear: dates.consumption - 1, end: eve })
  const amount = Math.round(path[path.length - 1].total)
  const horizon = Math.max(12, months || PLAN_DEFAULTS.years * 12)
  const until = addMonths(from, horizon)
  const flows = monthlyFlows({ ...options, toYear: Number(until.slice(0, 4)), end: until })
  return { amount, date: `${dates.consumption}-01-01`, months, monthly, rate, inflation, withdrawalRate, start, source, real, dates, retired, need, flows, origin }
}

/** Ce qui entre (positif) ou sort (négatif) chaque mois, en monnaie d'aujourd'hui ; `growth` : hausse du versement par an, en plus des prix. */
export const planSchedule = (flows, growth = 0) =>
  flows.map((month, i) => (month.contribution - month.drain) * (1 + growth) ** Math.floor(i / 12) - (month.need - month.pension))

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
