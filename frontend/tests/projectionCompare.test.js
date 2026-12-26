import { describe, expect, it } from 'vitest'
import { runBootstrap } from '../src/lib/bootstrap.js'
import { MODEL_CHOICES, testable } from '../src/lib/backtest.js'
import { compareMethods } from '../src/lib/projectionCompare.js'
import { quantile } from '../src/lib/projection.js'

const tested = testable(MODEL_CHOICES.find((model) => model.key === 'sixtyForty').classes)
const options = { start: 10000, contribution: 200, months: 120, goal: 40000, inflation: 0.02 }

describe('comparaison des méthodes de Projection', () => {
  it('donne les mêmes chiffres que la page de la méthode', () => {
    const rows = compareMethods({ monteCarlo: null, tested, options })
    const page = runBootstrap(tested.weights, options)
    expect(rows.bootstrap.chance).toBe(page.goalChance)
    expect(rows.bootstrap.median).toBe(quantile(page.finals, 0.5))
    expect(rows.scenarios.bad).toBeLessThan(rows.scenarios.median)
    expect(rows.scenarios.median).toBeLessThan(rows.scenarios.good)
    for (const key of ['bootstrap', 'regimes', 'macro']) expect(rows[key].bad).toBeLessThan(rows[key].good)
  })

  it('sans portefeuille testable ni simulation, rien à comparer', () => {
    expect(compareMethods({ monteCarlo: null, tested: null, options })).toEqual({})
  })
})
