import { describe, expect, it } from 'vitest'
import { pensionCurves, pensionRows, shiftMonth } from '../src/lib/firePensions.js'

// Estimations fictives : 1 000 € par mois à 62 ans, 1 300 € à 64 ans
const pensions = { 62: 1000, 64: 1300, 66: 0 }

describe('retraite selon l’âge de départ', () => {
  it('lignes utiles et mois décalés', () => {
    expect(pensionRows(pensions)).toEqual([{ age: 62, monthly: 1000 }, { age: 64, monthly: 1300 }])
    expect(shiftMonth('2040-11', 3)).toBe('2041-02')
    expect(pensionCurves({ pensions: {}, start: '2040-01' })).toBeNull()
  })

  it('cumul touché : rien avant le départ, puis un montant par mois', () => {
    const c = pensionCurves({ pensions, start: '2040-01', horizon: 70, yieldRate: 0 })
    expect(c.months[0]).toBe('2040-01')
    expect(c.months).toHaveLength(8 * 12 + 1)
    const [early, late] = c.curves
    expect(early.total[12]).toBe(12000)
    expect(late.start).toBe('2042-01')
    expect(late.total[23]).toBeNull()
    expect(late.total[24]).toBe(0)
    expect(late.total[36]).toBe(15600)
    // Sans rendement, placé = touché
    expect(late.invested[36]).toBe(15600)
  })

  it('âge où le départ tardif rattrape le plus jeune', () => {
    const c = pensionCurves({ pensions, start: '2040-01', horizon: 90, yieldRate: 0 })
    // 1 000 × (n + 24) = 1 300 × n, soit n = 80 mois après 64 ans
    expect(c.summary[1].catchUp).toBeCloseTo(64 + 80 / 12, 10)
    expect(c.summary[0].catchUp).toBeNull()
    expect(c.summary[1].total).toBe(1300 * 26 * 12)
  })

  it('placé : le rendement retarde le rattrapage du départ tardif', () => {
    const flat = pensionCurves({ pensions, start: '2040-01', horizon: 90, yieldRate: 0 })
    const placed = pensionCurves({ pensions, start: '2040-01', horizon: 90, yieldRate: 4 })
    expect(placed.summary[0].invested).toBeGreaterThan(flat.summary[0].invested)
    expect(placed.summary[1].catchUpInvested).toBeGreaterThan(placed.summary[1].catchUp)
    expect(placed.summary[1].catchUp).toBeCloseTo(flat.summary[1].catchUp, 10)
  })
})

describe('âges affichés sur le graphique', () => {
  it('les âges décochés ne sont pas tracés ; chaque âge garde sa couleur', async () => {
    const { firePensionsOption, pensionColors } = await import('../src/lib/charts/firePensions.js')
    const data = pensionCurves({ pensions: { 62: 1000, 64: 1300, 66: 1500 }, start: '2040-01', horizon: 80, yieldRate: 3 })
    const all = firePensionsOption(data, '3', undefined, [])
    const some = firePensionsOption(data, '3', undefined, [64])
    expect(all.series).toHaveLength(6) // touché et placé, pour trois âges
    expect(some.series).toHaveLength(4)
    expect(some.series.map((s) => s.name)).not.toContain(all.series[2].name)
    const colors = pensionColors(data.curves)
    expect(some.series[2].lineStyle.color).toBe(colors[66])
    expect(all.legend).toBeUndefined()
  })
})
