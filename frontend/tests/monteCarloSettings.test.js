// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { RUNS, SEED, loadMonteCarloSettings, monteCarloDefaults, monteCarloParams, monteCarloProposed } from '../src/lib/monteCarloSettings.js'
import { writePreference } from '../src/lib/preferences.js'
import { simulate } from '../src/lib/simulation.js'

const start = { date: '2026-01-15', debt: 10000, assets: [{ name: 'public equity', amount: 80000 }, { name: 'fiat', amount: 20000 }] }
const proposed = { goalAmount: 300000, goalDate: '2036-01-15', contribution: 1000 }

afterEach(() => writePreference('simulation', null))

describe('réglages de Monte Carlo partagés avec Annual review', () => {
  it('proposent des hypothèses par type d’actif et l’objectif donné', () => {
    const settings = monteCarloDefaults(start, proposed, 'EUR')
    expect(settings).toMatchObject({ goalAmount: 300000, goalDate: '2036-01-15', contribution: 1000, fees: 0.3, inflation: 2 })
    expect(Object.keys(settings.assets)).toEqual(['public equity', 'fiat'])
  })

  it('reprennent les réglages retenus par le navigateur (Monte Carlo)', () => {
    writePreference('simulation', JSON.stringify({ currency: 'EUR', contribution: 1500, assets: { fiat: { mu: 1 } } }))
    const settings = loadMonteCarloSettings(start, proposed, 'EUR')
    expect(settings.contribution).toBe(1500)
    expect(settings.assets.fiat.mu).toBe(1)
  })

  it('donnent les mêmes paramètres, donc la même chance, d’une page à l’autre', () => {
    const params = monteCarloParams(start, monteCarloDefaults(start, proposed, 'EUR'), 400)
    expect(params).toMatchObject({ runs: 400, seed: SEED, debt: 10000, contribution: 1000, goal: { months: 120, amount: 300000 } })
    expect(simulate(params).goalChance).toBe(simulate({ ...params }).goalChance)
    expect(RUNS).toBe(5000)
    expect(monteCarloParams(start, { goalDate: '' })).toBeNull()
  })

  it('proposent l’objectif du profil avant tout', () => {
    const p = monteCarloProposed(start, { goal: { amount: 500000, date: '2040-06-30', monthly: 800, currency: 'EUR' }, currency: 'EUR' })
    expect(p).toMatchObject({ goalAmount: 500000, goalDate: '2040-06-30', contribution: 800 })
  })
})
