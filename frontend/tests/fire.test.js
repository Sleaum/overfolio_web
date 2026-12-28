import { describe, expect, it } from 'vitest'
import { FIRE_DEFAULTS, realRate } from '../src/lib/fire.js'

describe('briques du calcul', () => {
  it('rendement réel et valeurs par défaut', () => {
    expect(realRate(5, 2)).toBeCloseTo(2.941, 3)
    expect(realRate(2, 2)).toBeCloseTo(0, 10)
    expect(FIRE_DEFAULTS).toMatchObject({ withdrawalRate: 4, inflation: 2, pensionAge: 64 })
  })
})
