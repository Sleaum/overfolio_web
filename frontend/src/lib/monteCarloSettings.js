// Réglages de la simulation de Monte-Carlo (Simulation > Monte Carlo), partagés avec Annual review (chance d'atteindre
// ton objectif) : les mêmes réglages, le même nombre de tirages et la même graine donnent la même chance sur les deux
// pages. Réglages retenus par le navigateur (préférence `simulation`) ; valeurs proposées : ton objectif (profil, lib/goal.js).
//
// - monteCarloDefaults : réglages proposés pour un point de départ (readPortfolio de lib/simulation.js) ;
// - loadMonteCarloSettings : ces réglages, remplacés par ceux retenus par le navigateur (montants convertis au dernier
//   taux s'ils étaient dans une autre devise) ;
// - monteCarloParams : paramètres de simulate() (lib/simulation.js) pour un point de départ et des réglages.

import { convertLatest } from './displayCurrency.js'
import { proposedGoal } from './goal.js'
import { readPreference } from './preferences.js'
import { assumptionFor, averageContribution, monthsBetween, readGoals } from './simulation.js'
import { WITHDRAWAL_DEFAULTS } from './withdrawals.js'

/** Nombre de trajectoires tirées (Simulation > Monte Carlo et Annual review). */
export const RUNS = 5000
/** Graine des tirages : la même simulation donne le même résultat d'une page à l'autre. */
export const SEED = 20261121

const round = (x) => Math.round(x * 100) / 100

/**
 * Objectif et versement proposés pour un point de départ : ton objectif (profil, `goal`), sinon la ligne d'objectif de
 * history, sinon le double de tes actifs dans 15 ans ; versement : celui de ton objectif, sinon la moyenne de inout
 * (proposedGoal de lib/goal.js). `history` et `inout` facultatives.
 */
export function monteCarloProposed(start, { history = null, inout = null, goal = {}, currency = 'EUR' } = {}) {
  if (!start?.date) return null
  let average = null
  try {
    average = averageContribution(inout)
  } catch {
    average = null
  }
  const [y, m, d] = start.date.split('-').map(Number)
  return proposedGoal({
    goal,
    currency,
    historyGoal: readGoals(history, start.date)[0] ?? null,
    average,
    start: start.assets.reduce((sum, asset) => sum + asset.amount, 0),
    from: start.date,
    fallbackDate: `${y + 15}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
  })
}

/**
 * Réglages proposés. `start` : { assets: [{ name, amount }], debt, date } ; `proposed` : { goalAmount, goalDate,
 * contribution } (proposedGoal de lib/goal.js) ; `currency` : devise des montants.
 */
export function monteCarloDefaults(start, proposed, currency) {
  const { goalAmount, goalDate, contribution } = proposed
  return {
    contribution,
    contributionGrowth: 0,
    debtPayment: 0,
    fees: 0.3,
    inflation: 2,
    fatTails: true,
    real: false, // les objectifs de la feuille sont en monnaie courante
    currency, // devise des montants ci-dessous
    goalAmount,
    goalDate,
    // Après l'objectif (lib/withdrawals.js) : taux de retrait (%), durée (années), stratégie montrée
    withdrawalRate: WITHDRAWAL_DEFAULTS.rate,
    withdrawalYears: WITHDRAWAL_DEFAULTS.years,
    withdrawalStrategy: WITHDRAWAL_DEFAULTS.strategy,
    assets: Object.fromEntries(
      start.assets.map((asset) => {
        const a = assumptionFor(asset.name)
        return [asset.name, { mu: round(a.mu * 100), sigma: round(a.sigma * 100), rho: a.rho, invest: a.invest, fees: a.fees }]
      }),
    ),
  }
}

// Montants retenus dans une autre devise (avant un changement dans l'en-tête ; anciens réglages : euros) :
// convertis au dernier taux ; sans taux, les valeurs proposées les remplacent.
const MONEY_SETTINGS = ['contribution', 'debtPayment', 'goalAmount']
function convertSaved(saved, to) {
  const from = typeof saved.currency === 'string' ? saved.currency : 'EUR'
  if (from !== to) {
    for (const key of MONEY_SETTINGS) {
      const value = saved[key] === undefined ? null : convertLatest(saved[key], from, to)
      if (value === null) delete saved[key]
      else saved[key] = Math.round(value)
    }
  }
  saved.currency = to
}

/** Réglages proposés, remplacés par ceux retenus par le navigateur (préférence `simulation`) quand il y en a. */
export function loadMonteCarloSettings(start, proposed, currency) {
  const base = monteCarloDefaults(start, proposed, currency)
  try {
    const saved = JSON.parse(readPreference('simulation') ?? 'null')
    if (saved && typeof saved === 'object') {
      convertSaved(saved, currency)
      for (const key of Object.keys(base)) if (key !== 'assets' && saved[key] !== undefined) base[key] = saved[key]
      for (const name of Object.keys(base.assets)) if (saved.assets?.[name]) Object.assign(base.assets[name], saved.assets[name])
    }
  } catch {
    // stockage indisponible ou illisible : valeurs proposées
  }
  return base
}

/** Paramètres de simulate() pour un point de départ et des réglages ; null sans date d'objectif. */
export function monteCarloParams(start, settings, runs = RUNS) {
  if (!start?.date || !settings?.goalDate) return null
  const months = monthsBetween(start.date, settings.goalDate)
  const horizon = Math.max(12, months)
  const inflation = (settings.inflation || 0) / 100
  // L'objectif est exprimé dans l'unité affichée : en euros d'aujourd'hui, il grossit avec l'inflation
  const goalNominal = settings.real ? settings.goalAmount * (1 + inflation) ** (months / 12) : settings.goalAmount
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
    contribution: settings.contribution || 0,
    contributionGrowth: (settings.contributionGrowth || 0) / 100,
    fees: Math.max(0, settings.fees || 0) / 100,
    inflation,
    years: horizon / 12,
    runs,
    seed: SEED,
    fatTails: settings.fatTails,
    goal: months > 0 && settings.goalAmount > 0 ? { months, amount: goalNominal } : null,
    startYear: y + (m - 1) / 12,
  }
}
