// Ton plan sur toute la vie (Plan > Your plan) : les années clés (fin des versements, début des retraits, retraite),
// la pension selon l'âge de départ, quand l'argent manque et ce que tu peux dépenser sans qu'il manque. Fonctions pures,
// testées dans tests/lifePlan.test.js ; la projection année par année est celle de lib/target.js (projectTotals).

import { assumptionFor } from './simulation.js'
import { monthlyFlows } from './target.js'
import { FIRE_DEFAULTS } from './fire.js'

/** Âge estimé au décès, jusqu'auquel l'argent doit durer ; sans année de naissance, durée des retraits projetée. */
export const LIFE_DEFAULTS = { lastAge: 95, years: 30 }

/** Âges de départ proposés dans le tableau des pensions. */
export const PENSION_TABLE_AGES = [62, 63, 64, 65, 66, 67]

/** Pension mensuelle au départ à `age` ans (profil fire : ton estimation pour cet âge, sinon la pension unique), ou 0. */
export const pensionAt = (fire, age) => fire.pensions?.[age] ?? fire.pension ?? 0

/** Ta retraite : { age, year (null sans année de naissance), monthly (pension) }. */
export function retirement(fire = {}) {
  const age = fire.pensionAge ?? FIRE_DEFAULTS.pensionAge
  return { age, year: fire.birthYear ? fire.birthYear + age : null, monthly: pensionAt(fire, age) }
}

/**
 * Les années du plan. Vides, les retraits commencent l'année de la retraite (sans année de naissance : `defaultStart`) et
 * les versements s'arrêtent l'année d'avant. `consumption` : première année de la phase Consommation, celle de la
 * retraite, ou des retraits s'ils commencent après. Renvoie { monthlyEnd, withdrawalStart, consumption, lastAge, lastYear }.
 * @param {object} o
 * @param {{ monthlyEnd?: number | null, withdrawalStart?: number | null, lastAge?: number | null }} [o.target] ta cible
 * @param {number | null} [o.retirementYear]
 * @param {number | null} [o.birthYear]
 * @param {number} o.defaultStart
 * @param {number} o.thisYear
 */
export function lifeDates({ target = {}, retirementYear = null, birthYear = null, defaultStart, thisYear }) {
  const withdrawalStart = target?.withdrawalStart ?? Math.max(retirementYear ?? defaultStart, thisYear + 1)
  const monthlyEnd = target?.monthlyEnd ?? withdrawalStart - 1
  const consumption = Math.max(retirementYear ?? withdrawalStart, withdrawalStart)
  const lastAge = target?.lastAge ?? LIFE_DEFAULTS.lastAge
  const lastYear = Math.max(birthYear ? birthYear + lastAge : withdrawalStart + LIFE_DEFAULTS.years, withdrawalStart + 1, thisYear + 2)
  return { monthlyEnd, withdrawalStart, consumption, lastAge, lastYear }
}

/** Dernier âge possible, et années laissées après le décès sur le graphique : la place de repousser le repère ④. */
export const MAX_LAST_AGE = 120
export const YEARS_AFTER_DEATH = 5

/** Années de l'axe : celles de la projection, puis quelques-unes, vides, après le décès (rien sans année de naissance). */
export function axisYears(years, birthYear) {
  const last = years[years.length - 1]
  const extra = birthYear ? Math.max(0, Math.min(YEARS_AFTER_DEATH, birthYear + MAX_LAST_AGE - last)) : 0
  return [...years, ...Array.from({ length: extra }, (_, i) => last + 1 + i)]
}

/** Première année où le patrimoine ne suffit plus, ou null. */
export const exhaustion = (path) => path.find((point) => point.shortfall > 1)?.year ?? null

/**
 * La plus grosse dépense annuelle (monnaie d'aujourd'hui, arrondie à la centaine) que la projection tient jusqu'au bout.
 * `run(dépense)` : la projection (projectTotals) ; null si les retraits ne sont jamais limités par le patrimoine.
 */
export function sustainableSpending(run) {
  const holds = (need) => exhaustion(run(need)) === null
  let low = 0
  let high = 10000
  while (holds(high)) {
    low = high
    high *= 2
    if (high > 1e12) return null
  }
  for (let i = 0; i < 60 && high - low > 1; i++) {
    const middle = (low + high) / 2
    if (holds(middle)) low = middle
    else high = middle
  }
  return Math.floor((low + 1) / 100) * 100
}

/** Trajectoires et graine des « marchés mauvais » du graphique. */
export const BAD_RUNS = 2000
export const BAD_SEED = 20261226

/**
 * Paramètres de simulate() (lib/simulation.js) pour la ligne « marchés mauvais » : les mêmes actifs et les mêmes mois que
 * le scénario central, en monnaie courante. `mix` : assetMix (rendements nets en %) ; `flows` : ceux de la projection en
 * monnaie courante (usePlanFlows) ; `risks` : volatilité et corrélation réglées dans Monte Carlo ({ actif: { sigma, rho } }
 * en %). Null sans actifs ou sans départ.
 */
export function badMarketParams({ mix, start, flows, span, inflation, risks = {} }) {
  if (!mix?.length || !(start > 0)) return null
  const months = monthlyFlows({ ...flows, ...span })
  if (!months.length) return null
  const assets = mix.map((bucket) => {
    const usual = assumptionFor(bucket.key)
    const own = risks[bucket.key] ?? {}
    return {
      name: bucket.key,
      amount: start * bucket.weight,
      share: bucket.share,
      mu: bucket.rate / 100,
      sigma: typeof own.sigma === 'number' ? own.sigma / 100 : usual.sigma,
      rho: typeof own.rho === 'number' ? own.rho : usual.rho,
      invest: true,
      fees: false,
    }
  })
  return {
    assets,
    schedule: months.map((month) => month.contribution - (month.drain + month.need - month.pension)),
    // La fin de chaque année du graphique
    checkpoints: months.flatMap((month, i) => (months[i + 1]?.year === month.year ? [] : [i + 1])),
    years: months.length / 12,
    inflation: inflation / 100,
    runs: BAD_RUNS,
    seed: BAD_SEED,
    fatTails: true,
  }
}

/** Le 10e centile de chaque année du graphique (la première : aujourd'hui), dans l'unité affichée. */
export function badMarketLine(result, { start, unit }) {
  if (!result) return null
  return [start, ...result.years.map((point) => (unit === 'real' ? point.real : point.nominal)[0])]
}

/** Phases du graphique, années comprises : [{ key: 'saving' | 'pause' | 'capital' | 'retirement' | 'withdrawals', from, to }]. */
export function lifePhases({ thisYear, monthlyEnd, withdrawalStart, retirementYear, lastYear }) {
  const retired = retirementYear === null ? null : Math.max(retirementYear, withdrawalStart)
  const list = [
    { key: 'saving', from: thisYear, to: Math.min(monthlyEnd, withdrawalStart - 1) },
    { key: 'pause', from: monthlyEnd + 1, to: withdrawalStart - 1 },
    { key: retired === null ? 'withdrawals' : 'capital', from: withdrawalStart, to: retired === null ? lastYear : retired - 1 },
    ...(retired === null ? [] : [{ key: 'retirement', from: retired, to: lastYear }]),
  ]
  return list.map((phase) => ({ ...phase, from: Math.max(phase.from, thisYear), to: Math.min(phase.to, lastYear) })).filter((phase) => phase.to >= phase.from)
}

/** Quelques années du besoin, en monnaie courante : [{ year, need, pension, taken }]. */
export function needTable({ need, pensionYearly, withdrawalStart, retirementYear, lastYear, thisYear, inflation }) {
  const retired = retirementYear === null ? withdrawalStart : Math.max(retirementYear, withdrawalStart)
  const years = [...new Set([withdrawalStart, retired, retired + 10])].filter((year) => year <= lastYear).sort((a, b) => a - b)
  return years.map((year) => {
    const factor = (1 + inflation / 100) ** (year - thisYear)
    const wanted = need * factor
    const pension = retirementYear !== null && year >= retirementYear ? pensionYearly * factor : 0
    return { year, need: wanted, pension, taken: Math.max(0, wanted - pension) }
  })
}
