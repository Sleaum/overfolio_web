import { describe, expect, it } from 'vitest'
import { bridgeBars } from '../src/lib/monthBridge.js'

describe('bridgeBars', () => {
  it('place les barres sur une échelle commune, zéro compris', () => {
    const bars = bridgeBars([
      { key: 'in', amount: 2000, from: 0, to: 2000 },
      { key: 'gain', amount: -3000, from: 2000, to: -1000 },
      { key: 'change', amount: -1000, from: 0, to: -1000 },
    ])
    // Échelle de −1 000 à 2 000 : zéro au tiers
    expect(bars[0].left).toBeCloseTo(100 / 3)
    expect(bars[0].width).toBeCloseTo(200 / 3)
    expect(bars[0].zero).toBeCloseTo(100 / 3)
    expect(bars[1]).toMatchObject({ left: 0, width: 100 })
    expect(bars[2].left).toBe(0)
    expect(bars[2].width).toBeCloseTo(100 / 3)
  })

  it('une barre nulle n’a pas de largeur, une toute petite garde 0,5 %', () => {
    const bars = bridgeBars([
      { key: 'in', amount: 0, from: 0, to: 0 },
      { key: 'out', amount: -1, from: 0, to: -1 },
      { key: 'gain', amount: 10000, from: -1, to: 9999 },
    ])
    expect(bars[0].width).toBe(0)
    expect(bars[1].width).toBe(0.5)
  })
})
