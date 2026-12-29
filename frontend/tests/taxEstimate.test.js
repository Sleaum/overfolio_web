import { describe, expect, it } from 'vitest'
import { estimateYear, latentTax, placementIncome, sumSales } from '../src/lib/taxes/estimate.js'
import { YEARS } from '../src/lib/taxes/rules.js'

const rules = YEARS[2026]
const sale = (gain, extra = {}) => ({ id: String(Math.random()), month: '2026-03', regime: 'securities', gain, proceeds: { low: 1000, high: 1000 }, ...extra })
const none = { dividends: 0, interest: 0, sheltered: 0 }
const estimate = (sales, entry = {}, received = none, ignored = []) => estimateYear({ rules, entry, sums: sumSales(sales, '2026', ignored), received })

describe('impôt estimé d’une année', () => {
  it('flat tax : 250 à 500 € de gain, 78,50 à 157 € d’impôt', () => {
    const result = estimate([sale({ low: 250, high: 500 })])
    expect(result.placements.low).toBeCloseTo(78.5, 6)
    expect(result.placements.high).toBeCloseTo(157, 6)
    expect(result).toMatchObject({ income: null, scale: null, best: null, remaining: null })
  })

  it('pertes et gains de titres s’additionnent, sans réduire les dividendes ni les cryptos', () => {
    const result = estimate([sale({ low: 100, high: 300 }), sale({ low: -400, high: -200 }), sale({ low: 100, high: 100 }, { regime: 'crypto' })], {}, { ...none, dividends: 100 })
    expect(result.placements.low).toBeCloseTo(62.8, 6)
    expect(result.placements.high).toBeCloseTo(94.2, 6)
  })

  it('cryptos : rien jusqu’à 305 € de ventes ; à cheval, seul le cas le plus haut est imposé', () => {
    const small = { regime: 'crypto', proceeds: { low: 250, high: 300 } }
    expect(estimate([sale({ low: 100, high: 200 }, small)]).placements.high).toBe(0)
    const across = estimate([sale({ low: 100, high: 200 }, { ...small, proceeds: { low: 300, high: 310 } })]).placements
    expect(across.low).toBe(0)
    expect(across.high).toBeCloseTo(62.8, 6)
  })

  it('vente écartée, autre année, prix d’achat inconnu', () => {
    const skipped = sale({ low: 100, high: 100 })
    const sums = sumSales([skipped, sale({ low: 5, high: 5 }, { month: '2025-12' }), sale(null)], '2026', [skipped.id])
    expect(sums.sales).toHaveLength(2)
    expect(sums).toMatchObject({ securities: { low: 0, high: 0 }, unknown: 1 })
  })

  it('barème moins cher à 0 % et à 11 % en couple ; pas à 30 %, ni à 11 % quand la décote se réduit', () => {
    const gain = [sale({ low: 1000, high: 1000 })]
    const low = estimate(gain, { salary1: 10000 })
    expect(low.best).toBe('scale')
    expect(low.scale.choice).toEqual({ capital: true, crypto: false })
    expect(low.scale.high).toBeCloseTo(186, 6) // prélèvements sociaux seulement
    expect(estimate(gain, { situation: 'couple', salary1: 64000 }).best).toBe('scale')
    expect(estimate(gain, { salary1: 60000 }).best).toBe('flat')
    expect(estimate(gain, { salary1: 25000 }).best).toBe('flat') // 11 % × 1,4525 = 16 %, plus que 12,8 %
    expect(estimate([], { salary1: 25000 }).best).toBeNull() // rien à comparer
  })

  it('total et reste à payer', () => {
    const result = estimate([sale({ low: 0, high: 1000 })], { salary1: 40000 / 0.9, withheld: 4000, credits: 100 })
    expect(result.income.tax).toBeCloseTo(4952.25, 2)
    expect(result.total.high).toBeCloseTo(4952.25 + 314, 2)
    expect(result.remaining.low).toBeCloseTo(852.25, 2)
  })

  it('dividendes de 2025 : 17,2 % de prélèvements sociaux, 18,6 % pour les plus-values', () => {
    const sums = sumSales([sale({ low: 100, high: 100 }, { month: '2025-05' })], '2025')
    expect(estimateYear({ rules: YEARS[2025], entry: {}, sums, received: { ...none, dividends: 100 } }).placements.low).toBeCloseTo(31.4 + 30, 6)
    expect(estimateYear({ rules: null, sums, received: none })).toBeNull()
  })
})

describe('dividendes et intérêts de income', () => {
  it('ceux du PEA et des livrets réglementés sont laissés de côté', () => {
    const columns = ['Date', 'Type', 'Instrument', 'Envelope', 'Amount']
    const rows = [['2026-05-01', 'Dividend', 'A', 'CTO', 100], ['2026-05-01', 'Dividend', 'B', 'PEA', 50], ['2026-12-31', 'Interest', 'Livret A', '', 30], ['2026-12-31', 'Interest', 'Compte à terme', '', 20], ['2025-05-01', 'Dividend', 'A', 'CTO', 9], ['2026-05-01', 'Rent', 'Studio', '', 800]]
    const table = { columns, rows: rows.map((row) => Object.fromEntries(columns.map((name, i) => [name, row[i]]))) }
    expect(placementIncome(table, '2026')).toEqual({ dividends: 100, interest: 20, sheltered: 80 })
    expect(placementIncome(null, '2026')).toEqual(none)
  })
})

describe('impôt si tu vendais aujourd’hui', () => {
  const portfolio = {
    columns: ['Asset', 'Instrument', 'Envelope', 'Assets Master Currency', 'Invested'],
    rows: [['public equity', 'A', 'CTO', 1500, 1000], ['public equity', 'B', 'PEA', 9000, 5000], ['fiat', 'Espèces', 'PEA', 1000, ''], ['public equity', 'C', 'Assurance vie', 20000, 9000], ['public equity', 'D', 'PEE', 100, 50], ['crypto', 'BTC', 'Wallet', 300, '']].map(
      ([a, i, e, v, c]) => ({ Asset: a, Instrument: i, Envelope: e, 'Assets Master Currency': v, Invested: c }),
    ),
  }
  const envelopes = { columns: ['Envelope', 'Opened', 'Contributions'], rows: [{ Envelope: 'PEA', Opened: '2015-01-01', Contributions: 6000 }, { Envelope: 'Assurance vie', Opened: '2010-01-01', Contributions: 10000 }] }
  const by = (today) => Object.fromEntries(latentTax({ portfolio, envelopes, rules, today }).map((item) => [item.kind, item]))

  it('par enveloppe, selon son âge', () => {
    const now = by('2026-12-29')
    expect(now.securities.tax).toBeCloseTo(157, 6)
    expect(now.pea).toMatchObject({ value: 10000, gain: 4000, reason: 'after' }) // liquidités du PEA comprises
    expect(now.pea.tax).toBeCloseTo(744, 6)
    expect(now.lifeInsurance.tax).toBeCloseTo(10000 * 0.172 + (10000 - 4600) * 0.075, 6)
    expect(now.pee).toMatchObject({ tax: null, reason: 'rules' })
    expect(now.crypto).toMatchObject({ tax: null, reason: 'invested' })
    const young = by('2016-01-01')
    expect(young.pea.tax).toBeCloseTo(4000 * 0.314, 6)
    expect(young.lifeInsurance.tax).toBeCloseTo(3000, 6)
  })
})
