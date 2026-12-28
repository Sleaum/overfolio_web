// Entrées, sorties et impôts : échelle en racine carrée (lib/charts/inout.js). Montants inventés.
import { describe, expect, it } from 'vitest'
import { inoutOption, rootTicks, signedRoot } from '../src/lib/charts/inout.js'

const month = (key, inflow, outflow = 0, tax = 0) => ({ key, inflow, outflow, tax })

describe('échelle en racine carrée', () => {
  it('quatre fois plus = deux fois plus haut, dans les deux sens', () => {
    expect(signedRoot(4000) / signedRoot(1000)).toBeCloseTo(2)
    expect(signedRoot(-400)).toBe(-20)
    expect(signedRoot(0)).toBe(0)
  })

  it('gradue des montants ronds, jamais trop serrés', () => {
    const span = Math.sqrt(20000) + Math.sqrt(6000)
    const ticks = rootTicks(20000, span)
    expect(ticks.slice(0, 5)).toEqual([20000, 10000, 5000, 2000, 1000])
    const heights = [...ticks.map(Math.sqrt), 0]
    heights.slice(1).forEach((height, i) => expect(heights[i] - height).toBeGreaterThan(0.05 * span))
    expect(rootTicks(0, span)).toEqual([])
  })

  it('va de la plus grosse sortie ou impôt à la plus grosse entrée', () => {
    const option = inoutOption([month('2026-01', 1000, 400), month('2026-02', 22500, 0, 2500)], { hasTax: true })
    expect(option.yAxis.min).toBe(-50)
    expect(option.yAxis.max).toBe(150)
    expect(option.series.map((serie) => serie.data[0])).toEqual([Math.sqrt(1000), -20, 0])
    const { customValues, formatter } = option.yAxis.axisLabel
    expect(option.yAxis.axisTick.customValues).toEqual(customValues)
    expect(customValues).toEqual([...customValues].sort((a, b) => a - b))
    expect(formatter(Math.sqrt(20000))).toMatch(/^20\sk€$/)
  })

  it('sans sortie, l’axe part de zéro', () => {
    const option = inoutOption([month('2026-01', 1000)], { hasTax: false })
    expect(option.yAxis.min).toBeCloseTo(0)
    expect(option.yAxis.axisLabel.customValues[0]).toBe(0)
  })
})
