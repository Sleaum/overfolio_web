import { describe, expect, it } from 'vitest'
import { RETURNS } from '../src/lib/backtestData.js'
import { testable } from '../src/lib/backtest.js'
import { addMonths, annualized, monthsBetween, projectPath, projectRuns, quantile, rollingAnnualized } from '../src/lib/projection.js'
import { SCENARIOS, defaultReturns, runScenarios, scenarioReturns, seriesDefaults, windowYears } from '../src/lib/scenarios.js'

describe('projection mois par mois', () => {
  it('sans versement : le départ grossit du rendement annuel, réparti sur douze mois', () => {
    const path = projectPath(() => 0.06, { start: 1000, months: 24 })
    expect(path.checkpoints.map((point) => point.month)).toEqual([12, 24])
    expect(path.checkpoints[0].value).toBeCloseTo(1060, 8)
    expect(path.final).toBeCloseTo(1000 * 1.06 ** 2, 8)
  })

  it('versement en fin de mois ; dernier point au dernier mois même hors fin d’année', () => {
    const path = projectPath(() => 0, { start: 0, contribution: 100, months: 18 })
    expect(path.checkpoints.map((point) => point.month)).toEqual([12, 18])
    expect(path.final).toBe(1800)
  })

  it('premier mois où l’objectif est atteint ; jamais sous zéro', () => {
    expect(projectPath(() => 0, { start: 0, contribution: 100, months: 24, goal: 1000 }).reached).toBe(10)
    expect(projectPath(() => 0, { start: 5000, months: 12, goal: 1000 }).reached).toBe(0)
    expect(projectPath(() => 0, { start: 100, contribution: -50, months: 12, goal: 1000 }).final).toBe(0)
  })

  it('tirages : centiles par année et chance d’atteindre l’objectif', () => {
    const result = projectRuns((run) => (run < 50 ? 0.1 : -0.1), { runs: 100, start: 1000, months: 12, goal: 1050 })
    expect(result.goalChance).toBe(0.5)
    expect(result.checkpoints[0].values[0]).toBeCloseTo(900, 8)
    expect(result.checkpoints[0].values[4]).toBeCloseTo(1100, 8)
  })

  it('chance d’atteindre l’objectif : à sa date, comme Monte Carlo ; l’avoir atteint avant est un autre chiffre', () => {
    // La moitié des tirages dépasse l'objectif la première année, puis repasse dessous
    const result = projectRuns((run, k) => (run < 50 ? [0.2, -0.3][k] : [0, 0.1][k]), { runs: 100, start: 1000, months: 24, goal: 1090 })
    expect(result.goalChance).toBe(0.5)
    expect(result.goalChance).toBe(result.finals.filter((value) => value >= 1090).length / 100)
    expect(result.everChance).toBe(1)
  })

  it('dates : mois entre deux dates, et date n mois plus tard', () => {
    expect(monthsBetween('2026-11-14', '2041-11-01')).toBe(180)
    expect(addMonths('2026-11-14', 2)).toBe('2027-01-01')
    expect(addMonths('2026-01-31', 11)).toBe('2026-12-01')
  })
})

describe('rendements historiques', () => {
  it('rendement annualisé : produit des années à la puissance 1 / n', () => {
    const list = RETURNS.stocks.slice(0, 3)
    expect(annualized('stocks', 1928, 1930)).toBeCloseTo(((1 + list[0]) * (1 + list[1]) * (1 + list[2])) ** (1 / 3) - 1, 12)
  })

  it('périodes glissantes : une par point de départ, triées', () => {
    const rolling = rollingAnnualized('bills', 20)
    expect(rolling).toHaveLength(RETURNS.bills.length - 19)
    expect(rolling).toEqual([...rolling].sort((a, b) => a - b))
    expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3)
  })
})

describe('scénarios', () => {
  it('durée des périodes comparées : l’horizon, entre 5 et 30 ans', () => {
    expect(windowYears(24)).toBe(5)
    expect(windowYears(15 * 12)).toBe(15)
    expect(windowYears(50 * 12)).toBe(30)
  })

  it('pessimiste ≤ central ≤ optimiste pour les actions ; valeurs en % à une décimale', () => {
    const stocks = seriesDefaults('stocks', 15)
    expect(stocks.pessimistic).toBeLessThan(stocks.central)
    expect(stocks.central).toBeLessThan(stocks.optimistic)
    const table = defaultReturns(['equity', 'cash'], 15)
    expect(Object.keys(table)).toEqual(SCENARIOS)
    expect(table.central.equity).toBe(Math.round(annualized('stocks') * 1000) / 10)
  })

  it('rendement du portefeuille : ses propres périodes, pas la moyenne des classes', () => {
    const alone = scenarioReturns(testable({ equity: 100 }), {}, 15)
    for (const key of SCENARIOS) expect(alone[key]).toBeCloseTo(seriesDefaults('stocks', 15)[key], 12) // une seule classe : inchangé

    const tested = testable({ equity: 60, bondsMid: 30, gold: 10 })
    const rates = scenarioReturns(tested, {}, 15)
    const mix = RETURNS.stocks.map((r, i) => 0.6 * r + 0.3 * RETURNS.bonds[i] + 0.1 * RETURNS.gold[i])
    expect(rates.central).toBeCloseTo(annualized(mix), 12)
    expect(rates.pessimistic).toBeCloseTo(quantile(rollingAnnualized(mix, 15), 0.1), 12)
    expect(rates.optimistic).toBeCloseTo(quantile(rollingAnnualized(mix, 15), 0.9), 12)
    const average = (key) => 0.6 * seriesDefaults('stocks', 15)[key] + 0.3 * seriesDefaults('bonds', 15)[key] + 0.1 * seriesDefaults('gold', 15)[key]
    expect(rates.pessimistic).toBeGreaterThan(average('pessimistic') + 0.01)
    expect(rates.optimistic).toBeLessThan(average('optimistic') - 0.01)
  })

  it('une classe modifiée à la main déplace le rendement de sa part × l’écart', () => {
    const tested = testable({ equity: 60, bondsMid: 40 })
    const base = scenarioReturns(tested, {}, 15)
    const edited = scenarioReturns(tested, { central: { equity: 5 } }, 15)
    expect(edited.central - base.central).toBeCloseTo(0.6 * (0.05 - annualized('stocks')), 12)
    expect(edited.pessimistic).toBe(base.pessimistic)
    expect(scenarioReturns(testable({ equity: 100 }), { central: { equity: 5 } }, 15).central).toBeCloseTo(0.05, 12)
  })

  it('trois projections à rendement fixe, et le mois où l’objectif est atteint', () => {
    const tested = testable({ equity: 100 })
    const edited = { pessimistic: { equity: 0 }, central: { equity: 5 }, optimistic: { equity: 10 } }
    const runs = runScenarios(tested, edited, { start: 1000, contribution: 0, months: 120, goal: 1500 })
    expect(runs.map((run) => run.key)).toEqual(SCENARIOS)
    expect(runs[0].reached).toBeNull()
    expect(runs[2].final).toBeCloseTo(1000 * 1.1 ** 10, 6)
    expect(runs[2].reached).toBeLessThan(runs[1].reached)
  })
})
