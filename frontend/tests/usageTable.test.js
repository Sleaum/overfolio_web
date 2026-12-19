// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { usageTable, usualSide } from '../src/lib/usageTable.js'
import { isUsagePair, setUsagePairs, splitUsage, usagePair, usagePairsOf } from '../src/lib/usageWealth.js'

// Feuille fictive : la maison et ses dettes rangées sous « euro » dans son compte, la voiture et son crédit, un livret
// en euros, des ETF
const COLS = ['Asset', 'Sub Asset', 'Envelope', 'Instrument', 'Assets Master Currency', 'Liabilities Master Currency']
const row = (asset, sub, envelope, instrument, assets, debts = '') => ({
  Asset: asset,
  'Sub Asset': sub,
  Envelope: envelope,
  Instrument: instrument,
  'Assets Master Currency': assets,
  'Liabilities Master Currency': debts,
})
const portfolio = {
  columns: COLS,
  rows: [
    row('real estate', 'property', 'Maison', 'House', 250000),
    row('real estate', 'euro', 'Maison', 'Plus-value', 40000),
    row('real estate', 'euro', 'Maison', 'Mortgage', '', -150000),
    row('depreciating', 'vehicule', 'Voiture', 'Car', 18000),
    row('depreciating', 'euro', 'Voiture', 'Car loan', '', -6000),
    row('fiat', 'euro', 'Livret A', 'Livret A', 12000),
    row('fiat', 'dollar', 'CTO', 'Cash USD', 1000),
    row('public equity', 'etf', 'PEA', 'ETF World', 30000),
    row('public equity', 'etf', 'CTO', 'ETF S&P', 20000),
    row('public equity', 'stock', 'CTO', 'Apple', 9000),
  ],
}

describe('choix par paire « type d’actif › sous-type »', () => {
  it('une paire ne touche que son type d’actif ; un sous-type seul, tous', () => {
    expect(isUsagePair(['real estate › euro'], 'real estate', 'euro')).toBe(true)
    expect(isUsagePair(['real estate › euro'], 'fiat', 'euro')).toBe(false)
    expect(isUsagePair(['Euro'], 'fiat', 'euro')).toBe(true)
    expect(splitUsage(portfolio, ['fiat › euro'], 'net')).toMatchObject({ usage: 12000, subtypes: ['euro'] })
  })

  it('remplace un sous-type seul de la feuille par ses paires ; garde ceux absents de la feuille', () => {
    const pairs = usagePairsOf(portfolio)
    expect(pairs).toHaveLength(8)
    // « euro » seul était coché (sous tous les types) ; repasser le livret en financier garde les dettes en usage
    const next = setUsagePairs(['Residence', 'euro', 'property'], pairs, [{ asset: 'fiat', sub: 'euro' }], false)
    expect(next).toEqual(['Residence', 'real estate › property', 'real estate › euro', 'depreciating › euro'])
    expect(isUsagePair(next, 'fiat', 'euro')).toBe(false)
    expect(isUsagePair(next, 'real estate', 'euro')).toBe(true)
    // Mettre en usage : la paire s'ajoute, sans doublon
    expect(setUsagePairs(next, pairs, [{ asset: 'fiat', sub: 'dollar' }], true)).toContain(usagePair('fiat', 'dollar'))
    expect(setUsagePairs(['vehicule'], pairs, [{ asset: 'depreciating', sub: 'vehicule' }], true)).toEqual(['depreciating › vehicule'])
  })
})

describe('tableau type d’actif puis sous-type', () => {
  it('les dettes et la plus-value suivent leur bien ; types et sous-types du plus gros au plus petit', () => {
    const t = usageTable(portfolio, ['property', 'vehicule'], 'net')
    expect(t.assets.map((a) => a.asset)).toEqual(['real estate', 'public equity', 'fiat', 'depreciating'])
    const realEstate = t.assets[0]
    expect(realEstate).toMatchObject({ amount: 140000, side: 'usage' })
    expect(realEstate.subs).toHaveLength(1)
    expect(realEstate.subs[0]).toMatchObject({ sub: 'property', amount: 140000, count: 1, examples: ['House'] })
    expect(realEstate.subs[0].linked).toEqual({ count: 2, envelope: 'Maison', names: ['Plus-value', 'Mortgage'] })
    const equity = t.assets[1]
    expect(equity.subs.map((s) => [s.sub, s.amount, s.count])).toEqual([['etf', 50000, 2], ['stock', 9000, 1]])
    expect(equity.subs[0].examples).toEqual(['ETF World', 'ETF S&P'])
    expect(t).toMatchObject({ financial: 72000, usage: 152000, total: 224000, counts: { financial: 4, usage: 2 } })
  })

  it('un bien repassé en financier : ses dettes réapparaissent sous leur sous-type ; type mixte', () => {
    const t = usageTable(portfolio, ['vehicule'], 'net')
    const realEstate = t.assets.find((a) => a.asset === 'real estate')
    expect(realEstate.subs.map((s) => [s.sub, s.amount, s.side])).toEqual([
      ['property', 250000, 'financial'],
      ['euro', -110000, 'financial'],
    ])
    const mixed = usageTable(portfolio, ['fiat › euro'], 'net').assets.find((a) => a.asset === 'fiat')
    expect(mixed.side).toBe('mixed')
  })

  it('remarque quand un choix va contre l’habitude ; en brut, la maison compte entière', () => {
    const t = usageTable(portfolio, ['property', 'vehicule', 'fiat › euro'], 'gross')
    const euro = t.assets.find((a) => a.asset === 'fiat').subs.find((s) => s.sub === 'euro')
    expect(euro).toMatchObject({ side: 'usage', usual: 'financial', warn: true })
    expect(t.assets.find((a) => a.asset === 'real estate').amount).toBe(290000)
    expect(usualSide('depreciating', 'vehicule')).toBe('usage')
    expect(usualSide('real estate', 'Residence')).toBe('usage')
    expect(usualSide('real estate', 'property')).toBeNull()
    expect(usualSide('public equity', 'etf')).toBe('financial')
    expect(usageTable({ columns: ['Asset', 'Assets Master Currency'], rows: [] }, [])).toBeNull()
  })
})
