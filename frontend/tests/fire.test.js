import { describe, expect, it } from 'vitest'
import { FIRE_DEFAULTS, monthsTo, realRate } from '../src/lib/fire.js'

describe('briques du calcul', () => {
  it('rendement réel et valeurs par défaut', () => {
    expect(realRate(5, 2)).toBeCloseTo(2.941, 3)
    expect(realRate(2, 2)).toBeCloseTo(0, 10)
    expect(FIRE_DEFAULTS).toMatchObject({ withdrawalRate: 4, inflation: 2, pensionAge: 64 })
  })

  it('mois pour atteindre un montant : sans rendement, déjà atteint, jamais', () => {
    expect(monthsTo({ start: 0, target: 12000, monthly: 1000, rate: 0 })).toBe(12)
    expect(monthsTo({ start: 50000, target: 40000, monthly: 0, rate: 0 })).toBe(0)
    expect(monthsTo({ start: 0, target: 1, monthly: 0, rate: 0 })).toBeNull()
    // Avec un rendement, plus tôt
    expect(monthsTo({ start: 0, target: 12000, monthly: 1000, rate: 10 })).toBe(12)
    expect(monthsTo({ start: 0, target: 120000, monthly: 1000, rate: 10 })).toBeLessThan(120)
  })
})
