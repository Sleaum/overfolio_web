// Écart de chaque placement financier à son cours moyen (page Volatility, lib/charts/trendGap.js). Données inventées.
import { describe, expect, it } from 'vitest'
import spec, { trendGaps } from '../src/lib/charts/trendGap.js'

const columns = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Ticker', 'Quantity', 'Assets Master Currency']
const row = (date, asset, sub, instrument, envelope, ticker, value) => ({
  Date: date, Asset: asset, 'Sub Asset': sub, Instrument: instrument, Envelope: envelope, Ticker: ticker, Quantity: 1, 'Assets Master Currency': value,
})
const trend = (symbol, pct) => ({ symbol, pct, price: 100 + pct, average: 100, currency: 'EUR', date: '2026-12-18' })
const rows = [
  row('2026-11-30', 'public equity', 'stock', 'Vendue', 'CTO', 'OLD', 900), // relevé passé : plus détenue
  row('2027-01-01', 'public equity', 'ETF', 'Monde', 'PEA', 'EPA:AAA', 300),
  row('2027-01-01', 'public equity', 'ETF', 'Monde', 'CTO', 'EPA:AAA', 100),
  row('2027-01-01', 'crypto', 'coin', 'Pièce', '', 'CCC', 100),
  row('2027-01-01', 'private equity', 'fund', 'Fonds fermé', 'AV', '', 200),
  row('2027-01-01', 'fiat', 'dollar', 'Compte', 'Banque', 'USD', 300),
  row('2027-01-01', 'real estate', 'residence', 'Maison', '', '', 5000),
]
const table = {
  name: 'history', columns, rows, projection: { date: '2027-01-01', rows: 6, source_date: '2026-12-20' },
  price_trends: {
    'vendue|cto||old': trend('OLD', 50),
    'monde|pea||aaa': trend('AAA.PA', 8),
    'monde|cto||aaa': trend('AAA.PA', 8),
    'pièce|||ccc': trend('CCC', -20),
    'compte|banque||usd': trend('USD', 30), // « USD » est aussi un ETF
  },
}

describe('trendGaps', () => {
  it('une barre par instrument, du plus bas au plus haut, enveloppes additionnées', () => {
    const { items } = trendGaps(table, ['Residence'])
    expect(items.map((item) => [item.name, item.pct, item.amount])).toEqual([['Pièce', -20, 100], ['Monde', 8, 400]])
  })

  it('patrimoine financier seulement : l’usage n’est ni dans le total ni parmi les placements sans moyenne', () => {
    const result = trendGaps(table, ['Residence'])
    expect(result.total).toBe(1000)
    expect(result.covered).toBe(500)
    expect(result.missing).toEqual(['Compte', 'Fonds fermé'])
  })

  it('deux titres de même nom portent leur ticker', () => {
    const twice = { ...table, rows: [...rows, row('2027-01-01', 'public equity', 'ETF', 'Monde', 'PEA', 'EPA:BBB', 50)], price_trends: { ...table.price_trends, 'monde|pea||bbb': trend('BBB.PA', 2) } }
    expect(trendGaps(twice, []).items.map((item) => item.name)).toEqual(['Pièce', 'Monde (BBB)', 'Monde (AAA)'])
  })
})

describe('graphique', () => {
  it('phrase de tête, barres et tableau', () => {
    const model = spec.build(table)
    expect(model.subtitle).toMatch(/^1 instruments? sur 2 .*80\s%/)
    expect(model.option.series[0].data.map((item) => item.value)).toEqual([-20, 8])
    expect(model.table.rows).toHaveLength(2)
    expect(model.note).toContain('Fonds fermé')
  })

  it('sans cours lus : le dit au lieu d’un graphique vide', () => {
    expect(spec.build({ ...table, price_trends: null }).empty).toBeTruthy()
  })
})
