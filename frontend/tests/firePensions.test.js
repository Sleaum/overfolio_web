import { describe, expect, it } from 'vitest'
import { curveCrossing, pensionCurves, pensionRows, shiftMonth } from '../src/lib/firePensions.js'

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

  it('âge où le départ tardif rattrape l’autre', () => {
    const c = pensionCurves({ pensions, start: '2040-01', horizon: 90, yieldRate: 0 })
    // 1 000 × (n + 24) = 1 300 × n, soit n = 80 mois après 64 ans
    const crossing = curveCrossing(c, c.curves, 'total')
    expect(crossing.age).toBeCloseTo(64 + 80 / 12, 10)
    expect(crossing).toMatchObject({ index: 104, value: 104000 })
    // Pas rattrapé avant l'âge de fin
    const short = pensionCurves({ pensions, start: '2040-01', horizon: 70, yieldRate: 0 })
    expect(curveCrossing(short, short.curves, 'total')).toBeNull()
  })

  it('placé : le rendement retarde le rattrapage du départ tardif', () => {
    const placed = pensionCurves({ pensions, start: '2040-01', horizon: 90, yieldRate: 4 })
    const received = curveCrossing(placed, placed.curves, 'total')
    expect(received.index).toBe(104)
    expect(curveCrossing(placed, placed.curves, 'invested').index).toBeGreaterThan(received.index)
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
  it('deux âges affichés : un trait par croisement, plein (touché) et en pointillés (placé)', async () => {
    const { ageText, firePensionsOption, pensionCrossings } = await import('../src/lib/charts/firePensions.js')
    const data = pensionCurves({ pensions: { 62: 1000, 64: 1300, 66: 1500 }, start: '2040-01', horizon: 90, yieldRate: 3 })
    expect(firePensionsOption(data, '3').series.some((s) => s.markLine)).toBe(false)
    const marked = firePensionsOption(data, '3', undefined, [66]).series.filter((s) => s.markLine)
    expect(marked.map((s) => s.markLine.lineStyle.type)).toEqual(['solid', [6, 4]])
    const { total, ages } = pensionCrossings(data, [66])
    expect(ages).toEqual([62, 64])
    // Du croisement jusqu'à l'abscisse
    expect(marked[0].markLine.data[0].map((p) => p.coord)).toEqual([[data.months[total.index], total.value], [data.months[total.index], 0]])
    expect(ageText(total.age)).toBe('70 ans et 8 mois')
    expect(ageText(70)).toBe('70 ans')
  })
})
