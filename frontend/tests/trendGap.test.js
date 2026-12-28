// Écart de chaque placement financier à son cours moyen (page Volatility, lib/charts/trendGap.js). Données inventées.
import { afterEach, describe, expect, it } from 'vitest'
import spec, { TREND_PHONE, shortHistory, signedSigmas, trendGaps } from '../src/lib/charts/trendGap.js'
import { setTrendMode } from '../src/lib/trendMode.js'

afterEach(() => setTrendMode('average'))

const columns = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Ticker', 'Quantity', 'Assets Master Currency']
const row = (date, asset, sub, instrument, envelope, ticker, value) => ({
  Date: date, Asset: asset, 'Sub Asset': sub, Instrument: instrument, Envelope: envelope, Ticker: ticker, Quantity: 1, 'Assets Master Currency': value,
})
const trend = (symbol, pct, sigmas = pct / 10, years = 20) => ({ symbol, pct, price: 100 + pct, average: 100, sigmas, line: 95, sigma: 0.2, years, currency: 'EUR', date: '2026-12-18' })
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
    expect(items.map((item) => [item.name, item.gap, item.amount])).toEqual([['Pièce', -20, 100], ['Monde', 8, 400]])
  })

  it('patrimoine financier seulement : l’usage n’est ni dans le total ni parmi les placements sans moyenne', () => {
    const result = trendGaps(table, ['Residence'])
    expect(result.total).toBe(1000)
    expect(result.covered).toBe(500)
    expect(result.missing).toEqual(['Fonds fermé']) // les liquidités ne sont pas nommées
  })

  it('deux titres de même nom portent leur ticker', () => {
    const twice = { ...table, rows: [...rows, row('2027-01-01', 'public equity', 'ETF', 'Monde', 'PEA', 'EPA:BBB', 50)], price_trends: { ...table.price_trends, 'monde|pea||bbb': trend('BBB.PA', 2) } }
    expect(trendGaps(twice, []).items.map((item) => item.name)).toEqual(['Pièce', 'Monde (BBB)', 'Monde (AAA)'])
  })
})

describe('titres cotés depuis trop peu de temps', () => {
  const young = { ...trend('NEW', null, null, null), average: null, line: null, sigma: null, price: 12 }
  const recent = { ...table, rows: [...rows, row('2027-01-01', 'public equity', 'stock', 'Nouvelle', 'CTO', 'NEW', 70)], price_trends: { ...table.price_trends, 'nouvelle|cto||new': young } }

  it('gardés en bas, sans barre, dans les deux lectures', () => {
    for (const mode of ['average', 'regression']) {
      setTrendMode(mode)
      const model = spec.build(recent)
      expect(model.option.series[0].data.map((item) => item.value)).toHaveLength(3)
      expect(model.option.series[0].data.at(-1).value).toBeNull()
      expect(model.option.yAxis.axisLabel.formatter('NEW')).toContain('pas assez de cours')
      expect(model.option.tooltip.formatter([{ dataIndex: 2 }])).toContain('pas assez de cours')
      expect(model.table.rows.at(-1)).toHaveLength(model.table.columns.length)
      expect(model.note).toContain('9 mois) : Nouvelle.')
      expect(model.note).not.toMatch(/(Sans cours connu|Sans droite).*Nouvelle/)
    }
  })

  it('aucun autre titre : le dit au lieu d’un graphique vide', () => {
    expect(spec.build({ ...recent, price_trends: { 'nouvelle|cto||new': young } }).empty).toContain('Nouvelle')
  })

  it('deux noms pour un même cours : les deux', () => {
    const gold = { ...table, rows: [...rows, row('2027-01-01', 'commodity', 'gold', 'Pièces', '', '20 f', 60), row('2027-01-01', 'commodity', 'gold', 'Lingot', '', 'un lingot', 40)] }
    gold.price_trends = { ...table.price_trends, 'pièces|||20 f': trend('GC=F', 3), 'lingot|||un lingot': trend('GC=F', 3) }
    expect(trendGaps(gold, ['Residence']).items.find((item) => item.symbol === 'GC=F')).toMatchObject({ name: 'Pièces, Lingot', amount: 100 })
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

describe('droite de régression', () => {
  const far = { ...table, price_trends: { ...table.price_trends, 'pièce|||ccc': trend('CCC', -20, 1.4), 'monde|pea||aaa': trend('AAA.PA', 8, -2.34) } }

  it('écarts en σ, dans leur propre ordre, avec les repères à 1, 2 et 3 σ', () => {
    setTrendMode('regression')
    const model = spec.build(far)
    expect(model.option.series[0].data.map((item) => item.value)).toEqual([-2.34, 1.4])
    expect(model.option.series[0].markLine.data.map((item) => item.xAxis)).toEqual([0, -1, 1, -2, 2, -3, 3])
    expect(model.subtitle).toMatch(/^1 instrument sur 2 à plus de 2 σ/)
    expect(model.table.columns).toHaveLength(model.table.rows[0].length)
    expect(TREND_PHONE.option(model.option).xAxis.interval).toBe(1)
  })

  it('prévient sous 20, 15 et 10 ans de cours', () => {
    expect([25, 20, 19.9, 15, 14.9, 10, 9.9, 1].map(shortHistory)).toEqual([0, 0, 20, 20, 15, 15, 10, 10])
    setTrendMode('regression')
    const model = spec.build({ ...table, price_trends: { ...table.price_trends, 'pièce|||ccc': trend('CCC', -20, 1.4, 8.4), 'monde|pea||aaa': trend('AAA.PA', 8, 1, 14) } })
    expect(model.note).toContain('Moins de 10 ans de cours, droite peu fiable (barre pâle) : Pièce.')
    expect(model.note).toContain('Moins de 15 ans de cours : Monde.')
    expect(model.option.series[0].data.map((item) => item.itemStyle.opacity)).toEqual([1, 0.5])
    expect(model.option.yAxis.axisLabel.formatter('CCC')).toContain('moins de 10 ans')
    expect(model.table.rows[1]).toContain('8,4 ans (moins de 10 ans)')
    setTrendMode('average')
    expect(spec.build(table).note).not.toContain('ans de cours')
  })

  it('personne au-delà de 2 σ : le dit', () => {
    setTrendMode('regression')
    expect(spec.build({ ...table, price_trends: { 'pièce|||ccc': trend('CCC', -5) } }).subtitle).toMatch(/^Aucun/)
  })

  it('cours lus avant la droite : la moyenne reste affichée, avec une phrase', () => {
    setTrendMode('regression')
    const model = spec.build({ ...table, price_trends: { 'pièce|||ccc': trend('CCC', -5, null) } })
    expect(model.subtitle).toContain('pas encore calculée')
    expect(model.option.series[0].data[0].value).toBe(-5)
  })

  it('signe et arrondi', () => {
    expect([signedSigmas(-1.26), signedSigmas(0.04), signedSigmas(2)]).toEqual(['−1,3\u00a0σ', '0\u00a0σ', '+2\u00a0σ'])
  })
})
