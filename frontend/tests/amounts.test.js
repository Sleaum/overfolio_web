import { describe, expect, it } from 'vitest'
import { amountTable, amountTotals, positiveDebts, rowAmounts } from '../src/lib/amounts.js'
import { readPortfolio } from '../src/lib/simulation.js'

const table = {
  columns: ['Asset', 'Instrument', 'Assets Master Currency', 'Liabilities Master Currency'],
  rows: [
    { Asset: 'public equity', Instrument: 'ETF World', 'Assets Master Currency': 10000 },
    { Asset: 'fiat', Instrument: 'Compte', 'Assets Master Currency': -2000 }, // découvert
    { Asset: 'real estate', Instrument: 'Pret', 'Liabilities Master Currency': -3000 },
  ],
}

describe('actif négatif : une dette', () => {
  it('le net additionne les signes ; le brut ne compte que les actifs', () => {
    expect(amountTotals(table)).toEqual({ assets: 10000, debts: -5000 })
    const sum = (mode) => amountTable(table, mode).rows.reduce((total, row) => total + row['Assets Master Currency'], 0)
    expect(sum('net')).toBe(5000)
    expect(sum('gross')).toBe(10000)
    expect(sum('debt')).toBe(5000)
    expect(rowAmounts(table)(table.rows[1])).toEqual({ assets: 0, debts: -2000 })
  })

  it('Monte Carlo part du même net', () => {
    const { assets, debt } = readPortfolio(table)
    expect(assets).toEqual([{ name: 'public equity', amount: 10000 }])
    expect(debt).toBe(5000)
  })
})

describe('positiveDebts', () => {
  it('nomme les dettes écrites en positif, une seule fois', () => {
    expect(positiveDebts(table)).toEqual([])
    const loan = { Asset: 'real estate', Instrument: 'Pret', 'Liabilities Master Currency': 3000 }
    expect(positiveDebts({ ...table, rows: [loan, loan, { Asset: 'fiat', 'Liabilities Master Currency': 10 }] })).toEqual(['Pret', 'fiat'])
    expect(positiveDebts({ columns: ['Asset'], rows: [] })).toEqual([])
  })
})
