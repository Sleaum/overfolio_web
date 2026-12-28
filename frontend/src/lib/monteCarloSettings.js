// Réglages propres à la simulation de Monte-Carlo (page Monte Carlo), partagés avec Annual review (chance d'atteindre ton
// objectif) : les mêmes réglages, le même nombre de tirages et la même graine donnent la même chance sur les deux pages.
// Objectif (début de la phase Consommation), versements, retraits, inflation, départ et portefeuille testé viennent de ton plan (lib/plan.js) ; ici ne
// restent que les réglages avancés, retenus par le navigateur (préférence `simulation`).
//
// - monteCarloStart : point de départ (montants par type d'actif et dettes), au patrimoine de départ du plan ;
// - monteCarloDefaults : réglages avancés proposés pour ce point de départ ;
// - loadMonteCarloSettings : ces réglages, remplacés par ceux retenus par le navigateur (montant du prêt converti au
//   dernier taux s'il était dans une autre devise) ;
// - monteCarloParams : paramètres de simulate() (lib/simulation.js) pour un point de départ, des réglages et un plan.

import { recordChange } from './planHistory.js'
import { ref } from 'vue'
import { convertLatest } from './displayCurrency.js'
import { PARAM_SERIES, seriesStats } from './parametric.js'
import { PLAN_DEFAULTS, planSchedule, priceLevel } from './plan.js'
import { readPreference, writePreference } from './preferences.js'
import { assumptionFor } from './simulation.js'

/** Nombre de trajectoires tirées (Monte Carlo et Annual review). */
export const RUNS = 5000
/** Graine des tirages : la même simulation donne le même résultat d'une page à l'autre. */
export const SEED = 20261121

const round = (x) => Math.round(x * 100) / 100

/** Nom d'un actif qui vient d'une classe de modèle (« class:gold ») plutôt que d'un type d'actif de ta feuille. */
export const CLASS_PREFIX = 'class:'

let history = null
/** Hypothèses d'une série historique : rendement moyen, volatilité et corrélation aux actions depuis 1928. */
function historicalAssumption(series) {
  history ??= seriesStats()
  const i = PARAM_SERIES.indexOf(series)
  return { mu: history.mean[i], sigma: history.vol[i], rho: history.corr[i][PARAM_SERIES.indexOf('stocks')], invest: true, fees: true }
}

/**
 * Point de départ de la simulation : { assets: [{ name, amount, assumption? }], debt, date } ou null.
 * - ta répartition d'aujourd'hui : tes actifs financiers et tes dettes (`positions` : lib/planSheet.js), à l'échelle du
 *   départ du plan si tu l'as changé ;
 * - ta cible ou un modèle (`tested` : testable() de lib/backtest.js) : le départ du plan placé selon ses classes, avec les
 *   hypothèses tirées de leur histoire.
 */
export function monteCarloStart({ plan, positions, tested = null, from }) {
  if (plan.source !== 'today') {
    if (!tested) return null
    return {
      assets: tested.classes.map((row) => ({ name: `${CLASS_PREFIX}${row.cls}`, amount: row.share * plan.start, assumption: historicalAssumption(row.series) })),
      debt: 0,
      date: from,
    }
  }
  if (!positions?.assets.length) return null
  const net = positions.assets.reduce((sum, asset) => sum + asset.amount, 0) - positions.debt
  const scale = plan.origin.start === 'mine' && net > 0 ? plan.start / net : 1
  return { assets: positions.assets.map((asset) => ({ ...asset, amount: asset.amount * scale })), debt: positions.debt * scale, date: from }
}

/** Réglages de la simulation saisis dans « Ton plan » (components/plan/PlanForm.vue), et non sur la page Monte Carlo. */
export const COMMON_SETTINGS = ['extraGrowth', 'debtPayment']

/** Change à chaque saisie depuis le formulaire : les pages ouvertes relisent leurs réglages (useMonteCarlo). */
export const simulationVersion = ref(0)

/** Ce qui est gardé, montant du prêt ramené dans la devise d'affichage ; {} sans rien de lisible. */
export function savedSimulation(currency) {
  try {
    const saved = JSON.parse(readPreference('simulation') ?? 'null')
    if (!saved || typeof saved !== 'object') return {}
    const from = typeof saved.currency === 'string' ? saved.currency : 'EUR'
    if (from !== currency && saved.debtPayment !== undefined) {
      const value = convertLatest(saved.debtPayment, from, currency)
      if (value === null) delete saved.debtPayment
      else saved.debtPayment = Math.round(value)
    }
    return { ...saved, currency }
  } catch {
    // stockage indisponible ou illisible : valeurs proposées
    return {}
  }
}

/** Garde un réglage saisi dans « Ton plan » ; null : la valeur proposée. */
export function saveSimulationSetting(key, value, currency) {
  const before = savedSimulation(currency)
  const saved = { ...before, currency }
  if (value === null) delete saved[key]
  else saved[key] = value
  const restore = (next) => {
    writePreference('simulation', JSON.stringify(next))
    simulationVersion.value += 1
    return Promise.resolve(true)
  }
  const done = restore(saved)
  if ((before[key] ?? null) !== value) recordChange({ field: 'simulation', before, after: saved, read: () => savedSimulation(currency), restore, done })
}

/** Réglages avancés proposés pour le point de départ `start` ; `currency` : devise du remboursement de prêt. */
export function monteCarloDefaults(start, currency) {
  return {
    extraGrowth: 0, // hausse annuelle du versement en plus de l'inflation (%)
    debtPayment: 0,
    fees: 0.3,
    fatTails: true,
    currency, // devise de debtPayment
    assets: Object.fromEntries(
      start.assets.map((asset) => {
        const a = asset.assumption ?? assumptionFor(asset.name)
        return [asset.name, { mu: round(a.mu * 100), sigma: round(a.sigma * 100), rho: round(a.rho), invest: a.invest, fees: a.fees }]
      }),
    ),
  }
}

/** Réglages avancés, remplacés par ceux retenus par le navigateur (préférence `simulation`) quand il y en a. */
export function loadMonteCarloSettings(start, currency) {
  const base = monteCarloDefaults(start, currency)
  const saved = savedSimulation(currency)
  // Les frais ne se saisissent plus ici : ceux de tes actifs sont dans tes hypothèses de marché (rendement déjà net)
  for (const key of Object.keys(base)) if (!['assets', 'currency', 'fees'].includes(key) && saved[key] !== undefined) base[key] = saved[key]
  const fromMarket = new Set(start.assets.filter((asset) => asset.assumption?.market).map((asset) => asset.name))
  for (const name of Object.keys(base.assets)) {
    if (!saved.assets?.[name]) continue
    // Rendement d'un actif de ta feuille : celui de tes hypothèses de marché, jamais un ancien réglage d'ici
    const { mu, fees, ...rest } = saved.assets[name]
    Object.assign(base.assets[name], fromMarket.has(name) ? rest : saved.assets[name])
  }
  return base
}

/** Paramètres de simulate() pour un point de départ, des réglages avancés et un plan ; null sans point de départ. */
export function monteCarloParams(start, settings, plan, runs = RUNS) {
  if (!start?.date || !settings?.assets) return null
  const months = plan.months
  const horizon = months > 0 ? Math.max(12, months) : PLAN_DEFAULTS.years * 12
  const inflation = plan.inflation / 100
  const [y, m] = start.date.split('-').map(Number)
  return {
    assets: start.assets.map((asset) => {
      const a = settings.assets[asset.name] ?? {}
      return {
        name: asset.name,
        amount: asset.amount,
        mu: (Number(a.mu) || 0) / 100,
        sigma: Math.max(0, Number(a.sigma) || 0) / 100,
        rho: Number(a.rho) || 0,
        invest: Boolean(a.invest),
        fees: Boolean(a.fees),
      }
    }),
    debt: start.debt,
    debtPayment: Math.max(0, settings.debtPayment || 0),
    // Versements et retraits de ton plan, mois par mois : ils suivent les prix
    schedule: planSchedule(plan.flows, (settings.extraGrowth || 0) / 100).map((amount, i) => amount * priceLevel(plan.inflation, i + 1)),
    fees: Math.max(0, settings.fees || 0) / 100,
    inflation,
    years: horizon / 12,
    runs,
    seed: SEED,
    fatTails: settings.fatTails,
    // Montant visé en monnaie d'aujourd'hui : il grossit avec les prix jusqu'à sa date
    goal: months > 0 && plan.amount > 0 ? { months, amount: plan.amount * priceLevel(plan.inflation, months) } : null,
    startYear: y + (m - 1) / 12,
  }
}
