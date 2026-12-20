import { describe, expect, it } from 'vitest'
import { envelopeAccounts } from '../src/lib/envelopeAccounts.js'
import { envelopeTotals, withdrawalOrder } from '../src/lib/fireOrder.js'

// Feuille fictive : une ligne par placement, l'enveloppe dans la colonne Envelope
const COLS = ['Asset', 'Envelope', 'Assets Master Currency', 'Liabilities Master Currency']
const row = (asset, envelope, assets, debts = '') => ({ Asset: asset, Envelope: envelope, 'Assets Master Currency': assets, 'Liabilities Master Currency': debts })
const portfolio = {
  columns: COLS,
  rows: [
    row('public equity', 'PEA', 60000),
    row('public equity', 'Assurance vie', 30000),
    row('fiat', 'Assurance vie', 10000),
    row('public equity', 'CTO', 20000),
    row('fiat', 'Livret A', 12000),
    row('public equity', 'PER', 8000),
    row('crypto', 'Ledger', 5000),
    row('fiat', '', 1000),
  ],
}
const envelopes = {
  columns: ['Envelope', 'Opened'],
  rows: [
    { Envelope: 'PEA', Opened: '2022-03-01' },
    { Envelope: 'Assurance vie', Opened: '2020-06-15' },
  ],
}

describe('ordre de retrait par enveloppe', () => {
  it('montant net par enveloppe, sans ligne sans enveloppe', () => {
    expect(envelopeTotals(portfolio)).toEqual([
      { name: 'PEA', amount: 60000 },
      { name: 'Assurance vie', amount: 40000 },
      { name: 'CTO', amount: 20000 },
      { name: 'Livret A', amount: 12000 },
      { name: 'PER', amount: 8000 },
      { name: 'Ledger', amount: 5000 },
    ])
  })

  it('à une date où les deux dates clés sont passées : assurance vie, PEA, compte-titres, puis le reste', () => {
    const order = withdrawalOrder(envelopeTotals(portfolio), envelopeAccounts(envelopes, '2030-01-01'))
    expect(order.map((group) => [group.step, group.envelopes.map((e) => e.name)])).toEqual([
      ['allowance', ['Assurance vie']],
      ['pea', ['PEA']],
      ['taxed', ['CTO']],
      ['cushion', ['Livret A']],
      ['locked', ['PER']],
      ['other', ['Ledger']],
    ])
    expect(order[1].envelopes[0]).toMatchObject({ keyDate: '2027-03-01', keyReached: true })
  })

  it('date clé pas encore passée, ou date d’ouverture inconnue', () => {
    const early = withdrawalOrder(envelopeTotals(portfolio), envelopeAccounts(envelopes, '2026-12-20'))
    // Fin 2026 : le PEA (2027) et l'assurance vie (2028) n'ont pas encore passé leur date clé
    expect(early.find((group) => group.step === 'wait').envelopes.map((e) => e.name)).toEqual(['PEA', 'Assurance vie'])
    expect(early.find((group) => group.step === 'allowance')).toBeUndefined()
    // Mi-2027 : le PEA, oui ; l'assurance vie, pas encore
    const mid = withdrawalOrder(envelopeTotals(portfolio), envelopeAccounts(envelopes, '2027-06-01'))
    expect(mid.map((group) => group.step).slice(0, 3)).toEqual(['pea', 'taxed', 'cushion'])
    expect(mid.find((group) => group.step === 'wait').envelopes.map((e) => e.name)).toEqual(['Assurance vie'])
    const unknown = withdrawalOrder(envelopeTotals(portfolio), [])
    expect(unknown.find((group) => group.step === 'unknownAge').envelopes.map((e) => e.name)).toEqual(['PEA', 'Assurance vie'])
  })
})
