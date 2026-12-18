import { describe, expect, it } from 'vitest'
import { bridgeBars, monthBridge } from '../src/lib/monthBridge.js'
import { periodChanges } from '../src/lib/snapshot.js'
import { amountTable } from '../src/lib/amounts.js'
import { historyCleanTable, inoutCleanTable } from './fixtures/index.js'

// Fixture history (net) : dernier relevé avant novembre 2026 = 31/10/2026, 125 000.
// Fixture inout (in - out - impôts) : 31/10/2026 1 200 (au départ : pas compté), 10/11/2026 9 000.

const inout = (rows) => ({ columns: ['Date', 'In', 'Out', 'Tax'], rows })

describe('monthBridge', () => {
  it('part du même relevé que « Ce mois-ci » et sépare versements et gain', () => {
    const bridge = monthBridge(historyCleanTable(), inoutCleanTable(), '2026-11-14', 140000)
    expect(bridge.start).toMatchObject({ iso: '2026-10-31', value: 125000 })
    expect(bridge.end).toMatchObject({ iso: '2026-11-14', value: 140000 })
    expect(bridge.flowsKnown).toBe(true)
    expect(bridge.inflows).toBe(9000)
    expect(bridge.outflows).toBe(0)
    expect(bridge.gain).toBe(6000)
    expect(bridge.change).toBe(15000)
    // Même écart que la variation du mois de Snapshot en net
    const month = periodChanges(amountTable(historyCleanTable(), 'net'), '2026-11-14', 140000).month
    expect(bridge.change).toBe(month.amount)
  })

  it('cascade : départ à 0, chaque étape repart de la précédente, la variation du mois de 0', () => {
    const table = inout([
      { Date: '2026-11-03', In: 2000, Out: 0, Tax: 0 },
      { Date: '2026-11-08', In: 0, Out: -500, Tax: -300 },
    ])
    const bridge = monthBridge(historyCleanTable(), table, '2026-11-14', 124000)
    expect(bridge.steps).toEqual([
      { key: 'in', amount: 2000, from: 0, to: 2000 },
      { key: 'out', amount: -800, from: 2000, to: 1200 },
      { key: 'gain', amount: -2200, from: 1200, to: -1000 },
      { key: 'change', amount: -1000, from: 0, to: -1000 },
    ])
  })

  it('ne compte que les lignes de inout jusqu’à la date des positions', () => {
    const table = inout([
      { Date: '2026-11-03', In: 2000, Out: 0, Tax: 0 },
      { Date: '2026-11-20', In: 5000, Out: 0, Tax: 0 },
    ])
    expect(monthBridge(historyCleanTable(), table, '2026-11-14', 130000).inflows).toBe(2000)
  })

  it('sans inout : seulement la variation du mois, versements non séparés', () => {
    const bridge = monthBridge(historyCleanTable(), null, '2026-11-14', 140000)
    expect(bridge.flowsKnown).toBe(false)
    expect(bridge.steps).toEqual([{ key: 'change', amount: 15000, from: 0, to: 15000 }])
  })

  it('sans relevé de départ ou sans history : rien', () => {
    expect(monthBridge(null, inoutCleanTable(), '2026-11-14', 1)).toBeNull()
    expect(monthBridge({ columns: ['Autre'], rows: [] }, null, '2026-11-14', 1)).toBeNull()
    expect(monthBridge(historyCleanTable(), null, '', 1)).toBeNull()
  })
})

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
