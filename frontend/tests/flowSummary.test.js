import { describe, expect, it } from 'vitest'
import { flowSummary } from '../src/lib/flowSummary.js'
import { computeReturns, periodPoints, readFlows, readWealth } from '../src/lib/returns.js'
import { historyCleanTable, inoutCleanTable } from './fixtures/index.js'

describe('flowSummary (chiffres clés de Flow)', () => {
  it('toute la période : mêmes chiffres que Performance', () => {
    const summary = flowSummary(historyCleanTable(), inoutCleanTable())
    const points = readWealth(historyCleanTable()).points
    const result = computeReturns(points, readFlows(inoutCleanTable()))
    expect(summary.start).toEqual({ iso: points[0].iso, value: points[0].value })
    expect(summary.end.value).toBe(points.at(-1).value)
    expect(summary.inflows).toBe(result.inflows)
    expect(summary.gain).toBe(result.gain)
    expect(summary.twr).toBe(result.twr)
    // départ + versements nets + gain = arrivée
    expect(summary.start.value + summary.netFlows + summary.gain).toBeCloseTo(summary.end.value)
  })

  it('une année : départ au dernier relevé de l’année d’avant', () => {
    const summary = flowSummary(historyCleanTable(), inoutCleanTable(), { year: '2026' })
    const chosen = periodPoints(readWealth(historyCleanTable()).points, '2026-01', '2026-12')
    expect(summary.start.iso).toBe(chosen[0].iso)
    expect(summary.start.iso < '2026-01-01').toBe(true)
    expect(summary.end.iso.startsWith('2026')).toBe(true)
  })

  it('sans inout : écart seulement, ni versements ni performance', () => {
    const summary = flowSummary(historyCleanTable(), null)
    expect(summary.flowsKnown).toBe(false)
    expect(summary.twr).toBeNull()
    expect(summary.change).toBe(summary.end.value - summary.start.value)
  })

  it('moins de deux relevés ou pas de table : rien', () => {
    expect(flowSummary(null, null)).toBeNull()
    expect(flowSummary(historyCleanTable(), null, { from: '2099-01', to: '2099-12' })).toBeNull()
  })
})
