// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { annualReview } from '../src/lib/annualReview.js'
import { feeRates, feeScale, yearFees } from '../src/lib/fees.js'

const table = (name, columns, rows) => ({ name, columns, rows: rows.map((row) => Object.fromEntries(columns.map((column, i) => [column, row[i]]))) })

// Trois relevés (fin 2024, mi-2025, fin 2025) : un ETF dans deux enveloppes, un fonds euros, un livret (sans frais), un prêt
const COLS = ['Date', 'Asset', 'Instrument', 'Envelope', 'Assets Master Currency', 'Liabilities Master Currency']
const history = () =>
  table('history', COLS, [
    ['2024-12-31', 'public equity', 'ETF World', 'PEA', 40000, 0],
    ['2024-12-31', 'public equity', 'ETF World', 'Assurance vie', 10000, 0],
    ['2024-12-31', 'fiat', 'Fonds euros', 'Assurance vie', 20000, 0],
    ['2024-12-31', 'fiat', 'Livret A', 'Livret A', 15000, 0],
    ['2024-12-31', 'real estate', 'Prêt', '', 0, -90000],
    ['2025-07-01', 'public equity', 'ETF World', 'PEA', 44000, 0],
    ['2025-07-01', 'public equity', 'ETF World', 'Assurance vie', 11000, 0],
    ['2025-07-01', 'fiat', 'Fonds euros', 'Assurance vie', 20000, 0],
    ['2025-07-01', 'fiat', 'Livret A', 'Livret A', 15000, 0],
    ['2025-12-31', 'public equity', 'ETF World', 'PEA', 48000, 0],
    ['2025-12-31', 'public equity', 'ETF World', 'Assurance vie', 12000, 0],
    ['2025-12-31', 'fiat', 'Fonds euros', 'Assurance vie', 21000, 0],
    ['2025-12-31', 'fiat', 'Livret A', 'Livret A', 15000, 0],
  ])
const PCOLS = ['Instrument', 'Envelope', 'Ticker', 'Fees']
const portfolio = (rows) => table('portfolio', PCOLS, rows)

describe('taux de frais', () => {
  it('lit une colonne en % ou en fractions (format pourcentage)', () => {
    expect(feeScale([0.2, 0.6, null])).toBe(1)
    expect(feeScale([0.002, 0.006])).toBe(100)
    expect(feeScale([0.03, 0.04])).toBe(1) // ETF très peu chers, écrits en %
    expect(feeScale([])).toBe(1)
  })

  it('par instrument et enveloppe, par instrument, par ticker ; portfolio avant stock, taux impossibles écartés', () => {
    const rates = feeRates(
      portfolio([
        ['ETF World', 'PEA', 'CW8', 0.2],
        ['ETF World', 'Assurance vie', '', 0.8],
        ['Fonds euros', 'Assurance vie', '', 0.6],
        ['Livret A', 'Livret A', '', ''],
        ['Fonds bizarre', '', '', 45],
      ]),
      table('stock', ['Instrument', 'Ticker', 'Fees'], [['ETF World', 'CW8', 0.38], ['Apple', 'AAPL', 0]]),
    )
    expect(rates.get('etf world|pea')).toBe(0.2)
    expect(rates.get('etf world|assurance vie')).toBe(0.8)
    expect(rates.get('etf world')).toBe(0.2)
    expect(rates.get('ticker:cw8')).toBe(0.2)
    expect(rates.get('apple')).toBe(0)
    expect(rates.has('livret a')).toBe(false)
    expect(rates.has('fonds bizarre')).toBe(false)
    expect(feeRates(null, null).size).toBe(0)
  })
})

describe('frais de l’année', () => {
  const review = annualReview(history(), null, '2025')

  it('les relevés de la période vont du départ à l’arrivée', () => {
    expect(review.dates).toEqual(['2024-12-31', '2025-07-01', '2025-12-31'])
  })

  it('chaque relevé × le taux de sa ligne, au prorata du temps ; lignes sans frais laissées de côté', () => {
    const rates = feeRates(
      portfolio([
        ['ETF World', 'PEA', '', 0.2],
        ['ETF World', 'Assurance vie', '', 0.8],
        ['Fonds euros', 'Assurance vie', '', 0.006], // seule cellule en fraction d'une colonne écrite en % : lue telle quelle
        ['Livret A', 'Livret A', '', ''],
      ]),
      null,
    )
    // Une seule échelle par colonne : avec 0,8 (≥ 0,05), la colonne est lue en %, 0,006 reste 0,006 %
    expect(rates.get('fonds euros')).toBeCloseTo(0.006)
    const fees = yearFees(history(), review.dates, rates)
    const first = (Date.parse('2025-07-01') - Date.parse('2024-12-31')) / 86400000 / 365.25
    const second = (Date.parse('2025-12-31') - Date.parse('2025-07-01')) / 86400000 / 365.25
    const pea = fees.lines.find((line) => line.envelope === 'PEA')
    expect(pea.fees).toBeCloseTo((40000 * first + 44000 * second) * 0.002)
    const av = fees.lines.find((line) => line.name === 'ETF World' && line.envelope === 'Assurance vie')
    expect(av.fees).toBeCloseTo((10000 * first + 11000 * second) * 0.008)
    expect(fees.lines.map((line) => line.name)).not.toContain('Livret A')
    expect(fees.lines[0]).toBe(pea) // les plus gros frais d'abord
    expect(fees.total).toBeCloseTo(fees.lines.reduce((sum, line) => sum + line.fees, 0))
    expect(fees.years).toBeCloseTo(first + second)
    // Taux moyen pondéré : frais / (montants × durée)
    const valueYears = fees.lines.reduce((sum, line) => sum + line.average * fees.years, 0)
    expect(fees.weightedRate).toBeCloseTo(fees.total / valueYears)
    expect(fees.invested).toBeCloseTo(valueYears / fees.years)
  })

  it('la colonne Fees de history passe avant portfolio ; rien sans taux ni relevés', () => {
    const own = table('history', [...COLS, 'Fees'], history().rows.map((row) => Object.values({ ...row, Fees: row.Instrument === 'Fonds euros' ? 1 : '' })))
    const fees = yearFees(own, review.dates, feeRates(portfolio([['Fonds euros', 'Assurance vie', '', 0.6]]), null))
    expect(fees.lines).toHaveLength(1)
    expect(fees.lines[0].rate).toBe(1)
    expect(yearFees(history(), review.dates, new Map())).toBeNull()
    expect(yearFees(history(), ['2025-12-31'], new Map([['etf world', 0.2]]))).toBeNull()
    expect(yearFees(null, review.dates, new Map())).toBeNull()
  })
})
