// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { usageTable, usualSide } from '../src/lib/usageTable.js'
import { choosePairs, isCurrencyTicker, isUsagePair, setUsagePairs, splitUsage, usagePair, usagePairsOf, withoutUsage } from '../src/lib/usageWealth.js'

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
    // Le livret, et la voiture avec son crédit (depreciating : d'usage par nature) ; pas les dettes de la maison
    expect(splitUsage(portfolio, ['fiat › euro'], 'net')).toMatchObject({ usage: 24000 })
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
  it('chaque sous-type garde sa ligne ; les dettes et la plus-value suivent leur bien et le disent', () => {
    const t = usageTable(portfolio, ['property', 'vehicule'], 'net')
    expect(t.assets.map((a) => a.asset)).toEqual(['real estate', 'public equity', 'fiat', 'depreciating'])
    const realEstate = t.assets[0]
    expect(realEstate).toMatchObject({ amount: 140000, side: 'usage' })
    expect(realEstate.subs.map((s) => [s.sub, s.amount, s.side, s.count])).toEqual([
      ['property', 250000, 'usage', 1],
      ['euro', -110000, 'usage', 2],
    ])
    expect(realEstate.subs[0].follows).toBeNull()
    expect(realEstate.subs[1].follows).toEqual({ sub: 'property', asset: 'real estate', envelope: 'Maison', part: false })
    expect(realEstate.subs[1].examples).toEqual(['Plus-value', 'Mortgage'])
    const equity = t.assets[1]
    expect(equity.subs.map((s) => [s.sub, s.amount, s.count])).toEqual([['etf', 50000, 2], ['stock', 9000, 1]])
    expect(equity.subs[0].examples).toEqual(['ETF World', 'ETF S&P'])
    expect(t).toMatchObject({ financial: 72000, usage: 152000, total: 224000, counts: { financial: 4, usage: 4 } })
  })

  it('un bien repassé en financier : ses dettes aussi ; type mixte', () => {
    const t = usageTable(portfolio, ['vehicule'], 'net')
    const realEstate = t.assets.find((a) => a.asset === 'real estate')
    expect(realEstate.side).toBe('financial')
    expect(realEstate.subs.map((s) => [s.sub, s.amount, s.side])).toEqual([
      ['property', 250000, 'financial'],
      ['euro', -110000, 'financial'],
    ])
    const mixed = usageTable(portfolio, ['fiat › euro'], 'net').assets.find((a) => a.asset === 'fiat')
    expect(mixed.side).toBe('mixed')
  })

  it('un sous-type qui suit un autre du même compte reste visible, et le mettre en financier l’en détache', () => {
    // Des liquidités en euros et en dollars dans le même CTO : seuls les euros sont choisis en usage
    const cto = {
      columns: COLS,
      rows: [row('fiat', 'euro', 'CTO', 'Cash EUR', 500), row('fiat', 'dollar', 'CTO', 'Cash USD', 1000), row('fiat', 'cad', 'CTO', 'Cash CAD', 20)],
    }
    const before = usageTable(cto, ['fiat › euro'], 'net').assets[0]
    expect(before.subs.map((s) => [s.sub, s.side])).toEqual([['dollar', 'usage'], ['euro', 'usage'], ['cad', 'usage']])
    const dollar = before.subs[0]
    expect(dollar.follows).toMatchObject({ sub: 'euro', envelope: 'CTO' })
    // Dollar choisi en financier : gardé avec la marque « ! », il ne suit plus les euros et reste une ligne à part
    const names = setUsagePairs(['fiat › euro'], usagePairsOf(cto), [{ asset: 'fiat', sub: 'dollar', follows: true }], false)
    expect(names).toEqual(['fiat › euro', '!fiat › dollar'])
    const after = usageTable(cto, names, 'net').assets[0]
    expect(after.subs.map((s) => [s.sub, s.side])).toEqual([['dollar', 'financial'], ['euro', 'usage'], ['cad', 'usage']])
    expect(after.side).toBe('mixed')
    // Remis en usage : la marque s'en va
    expect(setUsagePairs(names, usagePairsOf(cto), [{ asset: 'fiat', sub: 'dollar' }], true)).toEqual(['fiat › euro', 'fiat › dollar'])
    // Tout le type d'actif en financier : plus rien ne suit
    const allOff = setUsagePairs(names, usagePairsOf(cto), before.subs.map((s) => ({ asset: s.asset, sub: s.sub, follows: false })), false)
    expect(usageTable(cto, allOff, 'net').assets[0].side).toBe('financial')
  })

  it('une partie seulement des lignes suit un bien : sous-type mixte, montants justes', () => {
    const split = {
      columns: COLS,
      rows: [row('fiat', 'euro', 'Maison', 'Travaux', 3000), row('fiat', 'euro', 'Livret A', 'Livret A', 7000), row('fiat', 'dollar', 'Maison', 'Compte USD', 100)],
    }
    const t = usageTable(split, ['fiat › dollar'], 'net')
    const euro = t.assets[0].subs.find((s) => s.sub === 'euro')
    expect(euro).toMatchObject({ side: 'mixed', amount: 10000, usageAmount: 3000, warn: false })
    expect(euro.follows).toMatchObject({ sub: 'dollar', part: true })
    expect(t).toMatchObject({ usage: 3100, financial: 7000 })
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

describe('ticker : real estate sans cotation est d’usage par défaut', () => {
  // Même feuille fictive, avec une colonne Ticker : la maison et ses dettes ont « € », une SCPI a un vrai ticker
  const withTicker = {
    columns: [...COLS, 'Ticker'],
    rows: [
      { ...row('real estate', 'property', 'Maison', 'House', 250000), Ticker: '€' },
      { ...row('real estate', 'euro', 'Maison', 'Mortgage', '', -150000), Ticker: '€' },
      { ...row('real estate', 'scpi', 'Assurance vie', 'SCPI Rendement', 8000), Ticker: 'SCPIX' },
      { ...row('fiat', 'euro', 'Livret A', 'Livret A', 12000), Ticker: '€' },
      { ...row('public equity', 'etf', 'PEA', 'ETF World', 30000), Ticker: 'CW8' },
    ],
  }

  it('devise ou vide : pas de cotation', () => {
    expect(['€', '$', 'EUR', 'usd', '', ' THB '].every(isCurrencyTicker)).toBe(true)
    expect(['SCPIX', 'CW8', 'BTC'].some(isCurrencyTicker)).toBe(false)
  })

  it('sans rien choisir : la maison et son prêt en usage, la SCPI et le livret en financier', () => {
    expect(splitUsage(withTicker, [], 'net')).toMatchObject({ usage: 100000, financial: 50000 })
    expect(withoutUsage(withTicker, []).rows.map((r) => r.Instrument)).toEqual(['SCPI Rendement', 'Livret A', 'ETF World'])
    const realEstate = usageTable(withTicker, [], 'net').assets.find((a) => a.asset === 'real estate')
    expect(realEstate.side).toBe('mixed')
    expect(realEstate.subs.find((s) => s.sub === 'property')).toMatchObject({ side: 'usage', byDefault: 'ticker', follows: null })
    expect(realEstate.subs.find((s) => s.sub === 'scpi')).toMatchObject({ side: 'financial', byDefault: null })
  })

  it('un choix explicite passe avant le ticker, dans les deux sens', () => {
    // La maison en financier : marquée « ! », elle quitte l'usage
    const off = choosePairs(withTicker, [], [{ asset: 'real estate', sub: 'property' }], false)
    expect(off).toEqual(['!real estate › property'])
    expect(splitUsage(withTicker, off, 'net').usage).toBe(-150000)
    // La SCPI en usage : elle y entre ; remise en financier, pas de marque (rien d'autre ne la rend d'usage)
    const on = choosePairs(withTicker, [], [{ asset: 'real estate', sub: 'scpi' }], true)
    expect(splitUsage(withTicker, on, 'net').usage).toBe(108000)
    expect(choosePairs(withTicker, on, [{ asset: 'real estate', sub: 'scpi' }], false)).toEqual([])
    // Tout real estate en financier : chaque sous-type sans cotation est marqué
    const all = choosePairs(withTicker, [], usagePairsOf(withTicker).filter((p) => p.asset === 'real estate'), false)
    expect(splitUsage(withTicker, all, 'net').usage).toBe(0)
  })

  it('deux sous-types choisis dans le même compte : en mettre un en financier le sort en un clic', () => {
    const cto = {
      columns: COLS,
      rows: [row('fiat', 'euro', 'CTO', 'Cash EUR', 500), row('fiat', 'dollar', 'CTO', 'Cash USD', 1000)],
    }
    const names = ['fiat › euro', 'fiat › dollar']
    const next = choosePairs(cto, names, [{ asset: 'fiat', sub: 'dollar' }], false)
    expect(next).toEqual(['fiat › euro', '!fiat › dollar'])
    expect(splitUsage(cto, next, 'net')).toMatchObject({ usage: 500, financial: 1000 })
    // Tout fiat en financier : plus rien d'usage à suivre, aucune marque
    expect(choosePairs(cto, names, usagePairsOf(cto), false)).toEqual([])
  })

  it('sans colonne Ticker : pas de règle du ticker (seule la voiture, depreciating, est d’usage)', () => {
    expect(splitUsage(portfolio, [], 'net').usage).toBe(12000)
    expect(withoutUsage(portfolio, []).rows.map((r) => r.Instrument)).toContain('House')
  })

  it('depreciating : d’usage par défaut, et le dit ; mis en financier, il en sort', () => {
    const vehicle = usageTable(portfolio, [], 'net').assets.find((a) => a.asset === 'depreciating')
    expect(vehicle.subs.map((s) => [s.sub, s.side, s.byDefault])).toEqual([
      ['vehicule', 'usage', 'type'],
      ['euro', 'usage', 'type'],
    ])
    const off = choosePairs(portfolio, [], [{ asset: 'depreciating', sub: 'vehicule' }, { asset: 'depreciating', sub: 'euro' }], false)
    expect(off).toEqual(['!depreciating › vehicule', '!depreciating › euro'])
    expect(splitUsage(portfolio, off, 'net').usage).toBe(0)
  })
})
