import { describe, expect, it } from 'vitest'
import { budgetSavings, isSavings, liquidAssets, monthsCovered } from '../src/lib/budgetSavings.js'

const budget = (rows) => ({ columns: ['Source', 'Destination', 'Value'], rows: rows.map(([Source, Destination, Value]) => ({ Source, Destination, Value })) })

// Budget de la démo « family » : 6 240 € de revenus, 1 740 € vers Savings, réparti ensuite en cinq comptes
const family = budget([
  ['Salary 1', 'Budget', 3500], ['Salary 2', 'Budget', 2600], ['Family allowance', 'Budget', 140],
  ['Budget', 'Housing', 1250], ['Budget', 'Food', 1100], ['Budget', 'Children', 450], ['Budget', 'Transport', 700],
  ['Budget', 'Leisure', 400], ['Budget', 'Taxes', 600], ['Budget', 'Savings', 1740],
  ['Housing', 'Mortgage', 1000], ['Savings', 'PEE', 110], ['Savings', 'Emergency fund', 800],
])

describe('isSavings', () => {
  it('reconnaît Savings et Épargne, sans majuscules ni accents, en mot entier', () => {
    for (const name of ['Savings', 'saving', 'Épargne', 'EPARGNE', 'Épargne de précaution', 'Monthly savings', 'เงินออม']) {
      expect(isSavings(name)).toBe(true)
    }
    for (const name of ['Food', 'Emergency fund', 'Savingsplan', '']) expect(isSavings(name)).toBe(false)
  })
})

describe('budgetSavings', () => {
  it('revenus = flux des blocs sans flux entrant ; épargne = flux vers Savings', () => {
    const s = budgetSavings(family)
    expect(s.income).toBe(6240)
    expect(s.savings).toBe(1740)
    expect(s.expenses).toBe(4500)
    expect(s.rate).toBeCloseTo(1740 / 6240)
    expect(s.savingsFound).toBe(true)
  })

  it('ne compte pas deux fois un flux d’un bloc d’épargne vers un autre', () => {
    const s = budgetSavings(budget([['Salary', 'Savings', 1000], ['Salary', 'Rent', 2000], ['Savings', 'Épargne de précaution', 400]]))
    expect(s.savings).toBe(1000)
    expect(s.rate).toBeCloseTo(1 / 3)
  })

  it('sans bloc d’épargne : pas de taux, dépenses = revenus', () => {
    const s = budgetSavings(budget([['Salary', 'Rent', 1000], ['Salary', 'Food', 500]]))
    expect(s).toMatchObject({ income: 1500, savings: 0, expenses: 1500, rate: null, savingsFound: false })
  })

  it('sans flux : null', () => {
    expect(budgetSavings(budget([['Salary', 'Rent', 0]]))).toBeNull()
  })
})

describe('liquidAssets et monthsCovered', () => {
  const portfolio = {
    columns: ['Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Assets Master Currency', 'Liabilities Master Currency'],
    rows: [
      { Asset: 'fiat', 'Sub Asset': 'Cash', Instrument: 'Livret A', Envelope: 'Livret A', 'Assets Master Currency': 12000 },
      { Asset: 'fiat', 'Sub Asset': 'Fonds euros', Instrument: 'Fonds euros', Envelope: 'Assurance vie', 'Assets Master Currency': 15000 },
      { Asset: 'public equity', 'Sub Asset': 'ETF', Instrument: 'ETF World', Envelope: 'PEA', 'Assets Master Currency': 30000 },
      { Asset: 'real estate', 'Sub Asset': 'Residence', Instrument: 'Mortgage', 'Liabilities Master Currency': -200000 },
    ],
  }

  it('garde les lignes de la famille liquidités, actifs bruts', () => {
    expect(liquidAssets(portfolio)).toBe(27000)
    expect(liquidAssets(null)).toBeNull()
    expect(liquidAssets({ columns: ['Autre'], rows: [] })).toBeNull()
  })

  it('mois couverts = liquidités / dépenses du mois', () => {
    expect(monthsCovered(27000, 4500)).toBe(6)
    expect(monthsCovered(null, 4500)).toBeNull()
    expect(monthsCovered(27000, 0)).toBeNull()
  })
})
