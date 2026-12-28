// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { testable } from '../src/lib/backtest.js'
import { RUNS, SEED, loadMonteCarloSettings, monteCarloDefaults, monteCarloParams, monteCarloStart } from '../src/lib/monteCarloSettings.js'
import { resolvePlan } from '../src/lib/plan.js'
import { writePreference } from '../src/lib/preferences.js'
import { simulate } from '../src/lib/simulation.js'

const from = '2026-01-15'
const positions = { date: from, debt: 10000, assets: [{ name: 'public equity', amount: 80000 }, { name: 'fiat', amount: 20000 }] }
const planOf = (goal) =>
  resolvePlan({ goal: { monthly: 1000, ...goal }, currency: 'EUR', sheet: { start: 90000, average: null }, from, life: { target: { withdrawalStart: 2036 } } })

afterEach(() => writePreference('simulation', null))

describe('réglages de Monte Carlo partagés avec Annual review', () => {
  const plan = planOf({})
  const start = monteCarloStart({ plan, positions, from })

  it('partent de ton patrimoine financier net, à l’échelle du départ du plan si tu l’as changé', () => {
    expect(start).toEqual({ assets: positions.assets, debt: 10000, date: from })
    const doubled = monteCarloStart({ plan: planOf({ start: 180000 }), positions, from })
    expect(doubled.assets.map((asset) => asset.amount)).toEqual([160000, 40000])
    expect(doubled.debt).toBe(20000)
  })

  it('un portefeuille modèle : le départ du plan par classe, aux hypothèses de leur histoire', () => {
    const tested = testable({ equity: 60, bondsMid: 40 })
    const model = monteCarloStart({ plan: planOf({ source: 'model:sixtyForty' }), positions, tested, from })
    expect(model.assets.map((asset) => [asset.name, Math.round(asset.amount)])).toEqual([['class:equity', 54000], ['class:bondsMid', 36000]])
    const settings = monteCarloDefaults(model)
    expect(settings.assets['class:equity'].rho).toBe(1)
    expect(settings.assets['class:equity'].mu).toBeGreaterThan(settings.assets['class:bondsMid'].mu)
    expect(monteCarloStart({ plan: planOf({ source: 'target' }), positions, tested: null, from })).toBeNull()
  })

  it('ne gardent que les réglages avancés : le plan ne se copie plus dans le navigateur', () => {
    writePreference('simulation', JSON.stringify({ currency: 'EUR', contribution: 500, goalAmount: 1, inflation: 9, extraGrowth: 3, debtPayment: 100, fees: 0.5, assets: { fiat: { mu: 1 } } }))
    const settings = loadMonteCarloSettings(start)
    // Les frais ne se saisissent plus ici : ceux de tes actifs sont dans tes hypothèses de marché
    expect(settings).toMatchObject({ fees: 0.3 })
    expect(settings.assets.fiat.mu).toBe(1)
    for (const key of ['contribution', 'goalAmount', 'inflation', 'extraGrowth', 'debtPayment']) expect(settings).not.toHaveProperty(key)
    expect(monteCarloParams(start, settings, plan)).toMatchObject({ inflation: 0.02 })
  })

  it('un versement changé dans le plan arrive tout de suite', () => {
    const settings = loadMonteCarloSettings(start)
    expect(monteCarloParams(start, settings, planOf({ monthly: 1500 })).schedule[11]).toBeCloseTo(1500 * 1.02)
  })

  it('la hausse du versement compte dans la simulation comme dans l’objectif', () => {
    const rising = planOf({ monthlyGrowth: 10 })
    const params = monteCarloParams(start, monteCarloDefaults(start), rising)
    expect(params.schedule[11]).toBeCloseTo(1000 * 1.02)
    expect(params.schedule[23]).toBeCloseTo(1100 * 1.02 ** 2)
    expect(rising.amount).toBeGreaterThan(plan.amount)
  })

  it('donnent les mêmes paramètres, donc la même chance, d’une page à l’autre', () => {
    const params = monteCarloParams(start, monteCarloDefaults(start), plan, 400)
    expect(params).toMatchObject({ runs: 400, seed: SEED, debt: 10000 })
    // Le versement suit les prix, mois après mois
    expect(params.schedule[11]).toBeCloseTo(1000 * 1.02)
    // Objectif en monnaie d'aujourd'hui : il suit les prix jusqu'au début de la phase Consommation
    expect(params.goal.months).toBe(119)
    expect(params.goal.amount).toBeCloseTo(plan.amount * 1.02 ** (119 / 12))
    expect(simulate(params).goalChance).toBe(simulate({ ...params }).goalChance)
    expect(RUNS).toBe(5000)
    expect(monteCarloParams(null, monteCarloDefaults(start), plan)).toBeNull()
  })
})
