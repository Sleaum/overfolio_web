import { describe, expect, it } from 'vitest'
import { correlations } from '../src/lib/charts/correlation.js'
import { priceChanges } from '../src/lib/charts/volatility.js'
import { computeReturns, readWealth } from '../src/lib/returns.js'
import { dayBreakdown } from '../src/lib/snapshot.js'
import { adjustForSplits, splitRatio } from '../src/lib/splits.js'

// Données inventées : un titre qui gagne environ 1 % par mois, divisé par 10 en juillet ; un autre qui varie, sans division
const COLUMNS = ['Date', 'Asset', 'Instrument', 'Ticker', 'Quantity', 'Assets Master Currency']
const iso = (m) => `2026-${String(m).padStart(2, '0')}-05`
const line = (Date, Instrument, Ticker, Quantity, amount) => ({ Date, Asset: 'public equity', Instrument, Ticker, Quantity, 'Assets Master Currency': amount })
const history = (parts) => ({
  columns: COLUMNS,
  types: {},
  rows: Array.from({ length: 12 }, (_, i) => i + 1).flatMap((m) => [
    line(iso(m), 'Alpha', 'ALP', m >= 7 ? parts : 10, 1000 * 1.01 ** (m - 1) * (1 + 0.01 * (m % 3))),
    line(iso(m), 'Beta', 'BET', 5, 500 * (1 + 0.01 * (m - 1) + (m % 2 ? 0.02 : 0))),
  ]),
})

describe('splitRatio', () => {
  const at = (quantity, price) => ({ quantity, amount: quantity * price })

  it('division, regroupement, parts fractionnées', () => {
    expect(splitRatio(at(10, 100), at(100, 10.3))).toBe(10)
    expect(splitRatio(at(100, 1), at(10, 9.5))).toBeCloseTo(0.1, 12)
    expect(splitRatio(at(10.537, 100), at(21.074, 48))).toBe(2)
  })

  it('un achat, une vente ou une chute ne sont pas une division', () => {
    expect(splitRatio(at(10, 100), at(100, 101))).toBe(1) // 90 parts achetées
    expect(splitRatio(at(10, 100), at(5, 100))).toBe(1) // la moitié vendue
    expect(splitRatio(at(10, 100), at(10, 10))).toBe(1) // chute de 90 %
    expect(splitRatio(at(10, 100), at(23, 45))).toBe(1) // pas un nombre entier
    expect(splitRatio(at(0, 1), at(10, 1))).toBe(1)
  })

  it('adjustForSplits : deux divisions, et un prix sans quantité rangé du bon côté', () => {
    const points = [
      { iso: 'a', price: 100, quantity: 10 },
      { iso: 'b', price: 102, quantity: null },
      { iso: 'c', price: 10.4, quantity: null },
      { iso: 'd', price: 10.5, quantity: 100 },
      { iso: 'e', price: 5.3, quantity: 200 },
    ]
    expect(adjustForSplits(points).map(([key, price]) => [key, Number(price.toFixed(6))])).toEqual([['a', 5], ['b', 5.1], ['c', 5.2], ['d', 5.25], ['e', 5.3]])
  })
})

describe('Une division de titres ne change aucun chiffre', () => {
  const [plain, split] = [history(10), history(100)]

  it('Performance, patrimoine financier', () => {
    const returns = [plain, split].map((table) => {
      const { points, positionFlows } = readWealth(table, { scope: 'financial' })
      return computeReturns(points, positionFlows)
    })
    expect(returns[1].twr).toBeCloseTo(returns[0].twr, 10)
    expect(returns[1].gain).toBeCloseTo(returns[0].gain, 6)
    expect(returns[1].netFlows).toBeCloseTo(0, 6)
  })

  it('un vrai achat de 90 parts reste un versement', () => {
    const table = { ...plain, rows: plain.rows.map((row) => (row.Instrument === 'Alpha' && row.Date >= iso(7) ? { ...row, Quantity: 100, 'Assets Master Currency': row['Assets Master Currency'] * 10 } : row)) }
    const { positionFlows } = readWealth(table, { scope: 'financial' })
    expect(positionFlows.reduce((sum, flow) => sum + flow.amount, 0)).toBeCloseTo(9000 * 1.01 ** 6 * 1.01, 6)
  })

  it('Volatility et corrélations', () => {
    const pct = (table) => priceChanges(table, 6).lines.find((item) => item.instrument === 'Alpha').pct
    expect(pct(split)).toBeCloseTo((1.01 ** 6 - 1) * 100, 8)
    expect(correlations(split).matrix[0][1].value).toBeCloseTo(correlations(plain).matrix[0][1].value, 10)
  })

  it('Snapshot, 24 h : le prix de la veille est ramené aux nouvelles parts', () => {
    const portfolio = { columns: COLUMNS, types: {}, rows: [line('2026-12-22', 'Alpha', 'ALP', 1000, 1130)] }
    const previous = (price) => ({ date: '2026-12-21', prices: { 'alpha|||alp': price } })
    // Relevé du 5 décembre : 100 parts à 11,16 € ; divisées par 10 le 22, ou déjà le 21
    expect(dayBreakdown(portfolio, previous(11.2), { amount: 10 }, split).prices).toBeCloseTo(1130 - 1120, 6)
    expect(dayBreakdown(portfolio, previous(1.12), { amount: 10 }, split).prices).toBeCloseTo(1130 - 1120, 6)
  })
})
