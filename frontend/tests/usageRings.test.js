// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { usageRings } from '../src/lib/usageRings.js'

const COLS = ['Asset', 'Sub Asset', 'Instrument', 'Assets Master Currency', 'Liabilities Master Currency']
const row = (asset, sub, instrument, assets, debts = '') => ({ Asset: asset, 'Sub Asset': sub, Instrument: instrument, 'Assets Master Currency': assets, 'Liabilities Master Currency': debts })
const portfolio = {
  columns: COLS,
  rows: [
    row('real estate', 'Residence', 'House', 300000),
    row('real estate', 'Residence', 'Mortgage', '', -200000),
    row('depreciating', 'Vehicle', 'Car', 20000),
    row('public equity', 'ETF', 'World', 60000),
    row('fiat', 'Cash', 'Livret A', 20000),
  ],
}

describe('patrimoine financier et d’usage, un anneau pour chacun', () => {
  it('en net : montants, parts du total et un anneau par type d’actif pour chacun', () => {
    const r = usageRings(portfolio, ['Residence', 'Vehicle'], 'net')
    expect(r).toMatchObject({ financial: 80000, usage: 120000, total: 200000, subtypes: ['Residence', 'Vehicle'] })
    expect(r.shares).toEqual({ financial: 0.4, usage: 0.6 })
    expect(r.rings.financial.total).toBe(80000)
    expect(r.rings.financial.parts.map((part) => part.value).sort((a, b) => b - a)).toEqual([60000, 20000])
    expect(r.rings.usage.total).toBe(120000)
    expect(r.rings.usage.parts).toHaveLength(2) // immobilier (maison moins prêt), véhicule
  })

  it('en brut, la maison compte entière ; rien de coché : seule la voiture (depreciating, d’usage par nature)', () => {
    expect(usageRings(portfolio, ['Residence', 'Vehicle'], 'gross')).toMatchObject({ financial: 80000, usage: 320000 })
    const none = usageRings(portfolio, [], 'net')
    expect(none.usage).toBe(20000)
    expect(none.rings.usage.parts).toHaveLength(1)
    expect(none.rings.financial.total).toBe(180000)
    // La voiture choisie en financier : plus d'anneau d'usage
    const off = usageRings(portfolio, ['!depreciating › Vehicle'], 'net')
    expect(off.usage).toBe(0)
    expect(off.rings.usage).toBeNull()
  })

  it('usage négatif en net (prêt plus gros que le bien) : pas de part ; sans Sub Asset : rien', () => {
    const owing = { columns: COLS, rows: [row('real estate', 'Residence', 'House', 100000), row('real estate', 'Residence', 'Mortgage', '', -150000), row('fiat', 'Cash', 'Livret', 10000)] }
    const r = usageRings(owing, ['Residence'], 'net')
    expect(r.usage).toBe(-50000)
    expect(r.shares).toBeNull()
    expect(r.rings.usage).toBeNull()
    expect(usageRings({ columns: ['Asset', 'Assets Master Currency'], rows: [] }, ['Residence'])).toBeNull()
  })
})
