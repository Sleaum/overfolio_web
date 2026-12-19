import { describe, expect, it } from 'vitest'
import { areaOf, envelopeBreakdown } from '../src/lib/charts/envelopes.js'
import { areaLabel } from '../src/lib/funds.js'

const FUNDS = [
  {
    key: 'msci-world',
    index: 'MSCI World',
    names: ['msci world'],
    tickers: ['cw8'],
    exclude: [],
    exposures: { area: [['United States', 0.7], ['Japan', 0.1], ['France', 0.2]], sector: [] },
  },
]

const table = {
  columns: ['Asset', 'Instrument', 'Envelope', 'Area', 'Assets Master Currency'],
  rows: [
    { Asset: 'public equity', Instrument: 'ETF MSCI World', Envelope: 'pea', Area: 'World', 'Assets Master Currency': 10000 },
    { Asset: 'public equity', Instrument: 'LVMH', Envelope: 'pea', Area: 'france', 'Assets Master Currency': 1000 },
    { Asset: 'public equity', Instrument: 'Apple', Envelope: 'cto', Area: 'usa', 'Assets Master Currency': 2000 },
  ],
}
const cols = { envelope: 'Envelope', asset: 'Asset', value: 'Assets Master Currency' }

describe('Zones géographiques par enveloppe : les ETF selon leur indice, comme Strategy', () => {
  it('un ETF connu est réparti selon la composition de son indice ; la France regroupe l’action et la part de l’ETF', () => {
    const groups = envelopeBreakdown(table.rows, cols, 'Area', areaOf(table, 'Area', FUNDS))
    const pea = Object.fromEntries(groups.find((group) => group.name === 'PEA').parts)
    expect(pea[areaLabel('United States')]).toBeCloseTo(7000)
    expect(pea[areaLabel('Japan')]).toBeCloseTo(1000)
    expect(pea[areaLabel('France')]).toBeCloseTo(2000 + 1000)
    expect(pea.World).toBeUndefined()
    // « usa » et « United States » se regroupent sous le même nom
    const cto = Object.fromEntries(groups.find((group) => group.name === 'CTO').parts)
    expect(cto[areaLabel('United States')]).toBe(2000)
  })

  it('sans composition connue : la colonne Area', () => {
    const groups = envelopeBreakdown(table.rows, cols, 'Area', areaOf(table, 'Area', []))
    const pea = Object.fromEntries(groups.find((group) => group.name === 'PEA').parts)
    expect(pea.World).toBe(10000)
  })
})
