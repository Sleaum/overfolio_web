import { describe, expect, it } from 'vitest'
import { areaLabel, fundMatcher, sectorLabel, words } from '../src/lib/funds.js'
import { buildStrategy } from '../src/lib/strategy.js'

// Catalogue tel que GET /api/funds/ le donne (raccourci) : deux indices, dont un sans composition chargée
const FUNDS = [
  {
    key: 'msci-world',
    index: 'MSCI World',
    names: ['msci world', 'core msci world'],
    tickers: ['cw8', 'iwda'],
    exclude: ['small', 'value'],
    as_of: '2026-12-10',
    exposures: {
      area: [['United States', 0.7], ['Japan', 0.1], ['France', 0.2]],
      sector: [['Information Technology', 0.6], ['Financials', 0.4]],
    },
  },
  { key: 'sp500', index: 'S&P 500', names: ['sp 500', 'sp500'], tickers: ['pe500', '500'], exclude: [], as_of: null, exposures: { area: [], sector: [] } },
]

describe('ETF : reconnaître l’indice suivi', () => {
  const match = fundMatcher(FUNDS)

  it('par le nom, sans accents ni ponctuation, et pas pour une variante', () => {
    expect(words('S&P 500')).toEqual(['sp', '500'])
    expect(match({ texts: ['Amundi MSCI World'] })?.key).toBe('msci-world')
    expect(match({ texts: ['S&P 500 Amundi'] })?.key).toBe('sp500')
    expect(match({ texts: ['MSCI World Small Cap'] })).toBeNull()
    expect(match({ texts: ['LVMH'] })).toBeNull()
  })

  it('par le ticker, ou une colonne Index qui l’emporte', () => {
    expect(match({ texts: ['Mon ETF'], tickers: ['EPA:CW8'] })?.key).toBe('msci-world')
    expect(match({ texts: ['cw8'] })?.key).toBe('msci-world')
    expect(match({ index: 'S&P 500', texts: ['msci world'] })?.key).toBe('sp500')
    expect(match({ index: 'Nasdaq 100', texts: ['msci world'] })).toBeNull()
  })

  it('noms des secteurs et des pays dans la langue du site', () => {
    expect(sectorLabel('Information Technology')).toBe('Technologies de l’information')
    expect(sectorLabel('autre chose')).toBe('Autre chose')
    expect(sectorLabel('Technologie')).toBe(sectorLabel('Information Technology')) // ta feuille et les ETF se regroupent
    expect(sectorLabel('Santé')).toBe('Santé')
    expect(areaLabel('usa')).toBe(areaLabel('United States'))
    expect(areaLabel('world')).toBe('World')
  })
})

const table = (rows) => ({
  name: 'portfolio',
  columns: ['Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Area', 'Sector', 'Moat', 'Assets Master Currency'],
  rows,
})

describe('Strategy : un ETF réparti selon la composition de son indice', () => {
  const portfolio = table([
    { Asset: 'public equity', 'Sub Asset': 'stock', Instrument: 'lvmh', Envelope: 'pea', Area: 'france', Sector: 'Luxe', Moat: 'wide', 'Assets Master Currency': 1000 },
    { Asset: 'public equity', 'Sub Asset': 'etf', Instrument: 'msci world', Envelope: 'pea', Area: '', Sector: '', Moat: '', 'Assets Master Currency': 10000 },
    { Asset: 'public equity', 'Sub Asset': 'etf', Instrument: 'sp500', Envelope: 'pea', Area: '', Sector: '', Moat: '', 'Assets Master Currency': 500 },
  ])

  it('pays, secteurs et carte : le MSCI World est ventilé, la France regroupe l’action et la part de l’ETF', () => {
    const model = buildStrategy(portfolio, null, 'all', FUNDS)
    const area = model.charts.find((chart) => chart.key === 'area')
    const byName = Object.fromEntries(area.categories.map((c) => [c.name, c.value]))
    expect(byName[areaLabel('United States')]).toBeCloseTo(7000)
    expect(byName[areaLabel('France')]).toBeCloseTo(1000 + 2000)
    // S&P 500 sans composition chargée : reste en « Non renseigné », et la page le dit
    expect(area.unknownShare).toBeCloseTo(500 / 11500)
    expect(model.fundsWaiting).toBe(true)
    expect(model.notes.join(' ')).toContain('sp500')

    const sector = model.charts.find((chart) => chart.key === 'sector')
    expect(sector.categories.find((c) => c.name === 'Technologies de l’information').value).toBeCloseTo(6000)

    const us = model.map.countries.find((country) => country.code === 'US')
    expect(us.value).toBeCloseTo(7000)
    expect(us.items[0].name).toBe('msci world')
  })

  it('moat : les ETF forment la catégorie « ETF indiciel » au lieu de « Non renseigné »', () => {
    const moat = buildStrategy(portfolio, null, 'all', FUNDS).charts.find((chart) => chart.key === 'moat')
    expect(moat.categories.map((c) => c.name)).toContain('ETF indiciel')
    expect(moat.unknownShare).toBe(0)
  })

  it('sans composition (liste vide) : comme avant, rien n’est ventilé', () => {
    const model = buildStrategy(portfolio, null, 'all', [])
    expect(model.charts.find((chart) => chart.key === 'area').unknownShare).toBeCloseTo(10500 / 11500)
    expect(model.notes.join(' ')).toContain('msci world') // ETF sans indice connu, signalé
  })
})
