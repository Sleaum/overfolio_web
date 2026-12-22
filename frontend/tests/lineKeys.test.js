import { describe, expect, it } from 'vitest'
import { performanceByGroup } from '../src/lib/charts/subAssetPerformance.js'
import { priceChanges } from '../src/lib/charts/volatility.js'
import { lineKeyReader, matchLines, shortTicker } from '../src/lib/lineKeys.js'
import { dayBreakdown } from '../src/lib/snapshot.js'

// Données inventées : deux ETF de même nom dans le même PEA, à des prix très différents, chacun à +2 %
const COLUMNS = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Broker', 'Ticker', 'Quantity', 'Assets Master Currency']
const row = (Date, Ticker, quantity, price, extra = {}) => ({
  Date, Asset: 'public equity', 'Sub Asset': 'etf', Instrument: 'MSCI World', Envelope: 'PEA', Broker: 'Alpha', Ticker, Quantity: quantity, 'Assets Master Currency': quantity * price, ...extra,
})
const table = (rows, extra = {}) => ({ columns: COLUMNS, types: {}, rows, ...extra })
const changes = (data, months = 1) => priceChanges(data, months).lines.map((line) => [line.name, Number(line.pct.toFixed(4))])

describe('Clé d’une ligne', () => {
  it('instrument, enveloppe, courtier, puis ticker sans sa place de cotation', () => {
    const key = lineKeyReader(COLUMNS)
    expect(key(row('2026-12-05', 'EPA:AAA', 1, 1))).toBe('msci world|pea|alpha|aaa')
    expect(key(row('2026-12-05', ' AAA ', 1, 1))).toBe('msci world|pea|alpha|aaa')
    expect(key(row('2026-12-05', null, 1, 1))).toBe('msci world|pea|alpha')
    expect(lineKeyReader(['Instrument'])({ Instrument: 'Or' })).toBe('or||')
    expect(shortTicker('NASDAQ:NVDA')).toBe('NVDA')
  })

  it('relie une ligne à celle d’un autre jour : même clé, ou seule ligne sans ticker', () => {
    const match = (current, known) => Object.fromEntries(matchLines(current, known))
    expect(match(['a|p|x|t1', 'a|p|x|t2'], ['a|p|x|t2', 'a|p|x|t1'])).toEqual({ 'a|p|x|t1': 'a|p|x|t1', 'a|p|x|t2': 'a|p|x|t2' })
    expect(match(['a|p|x|t1'], ['a|p|x'])).toEqual({ 'a|p|x|t1': 'a|p|x' }) // relevé d'avant la colonne Ticker
    expect(match(['a|p|x'], ['a|p|x|t1'])).toEqual({ 'a|p|x': 'a|p|x|t1' })
    expect(match(['a|p|x|t1', 'a|p|x|t2'], ['a|p|x'])).toEqual({}) // à qui est ce prix ?
    expect(match(['a|p|x|t1'], ['a|p|x|t2'])).toEqual({}) // un autre titre
  })
})

describe('Deux ETF de même nom dans la même enveloppe', () => {
  const before = [row('2026-11-05', 'EPA:AAA', 10, 100), row('2026-11-05', 'EPA:BBB', 10, 10)]
  // 90 parts de BBB achetées entre les deux relevés
  const after = [row('2026-12-05', 'EPA:AAA', 10, 102), row('2026-12-05', 'EPA:BBB', 100, 10.2)]

  it('Volatility : chacun a sa variation, un achat ne la change pas, et le ticker les distingue', () => {
    expect(changes(table([...before, ...after]))).toEqual([['MSCI World · AAA', 2], ['MSCI World · BBB', 2]])
  })

  it('Snapshot : la variation du sous-type est la bonne', () => {
    const { groups } = performanceByGroup(table([...before, ...after]), [30])
    expect(groups).toHaveLength(1)
    expect(groups[0].changes[0]).toBeCloseTo(2, 6)
  })

  it('un ETF remplacé par un autre de même nom n’est pas une chute', () => {
    const { lines, missing } = priceChanges(table([before[0], after[1]]), 1)
    expect(lines).toEqual([])
    expect(missing).toEqual(['MSCI World (PEA)'])
  })

  it('un ancien relevé sans ticker et les prix gardés avant lui servent encore', () => {
    expect(changes(table([row('2026-11-05', null, 10, 100), after[0]]))).toEqual([['MSCI World', 2]])
    const prices = { keys: ['msci world|pea|alpha'], days: [{ date: '2026-11-05', prices: [101] }] }
    expect(changes(table([row('2026-10-05', 'AAA', 10, 90), after[0]], { price_days: prices }))).toEqual([['MSCI World', Number(((102 / 101 - 1) * 100).toFixed(4))]])
  })

  it('Snapshot, 24 h : part due aux prix de chaque ETF, avec des prix gardés sans ou avec ticker', () => {
    const both = { date: '2026-12-04', prices: { 'msci world|pea|alpha|aaa': 101, 'msci world|pea|alpha|bbb': 10 } }
    expect(dayBreakdown(table(after), both, { amount: 50 })).toEqual({ prices: expect.closeTo(30, 6), rest: expect.closeTo(20, 6), lines: 2 })
    const old = { date: '2026-12-04', prices: { 'msci world|pea|alpha': 101 } }
    expect(dayBreakdown(table([after[0]]), old, { amount: 10 }).prices).toBeCloseTo(10, 6)
    expect(dayBreakdown(table(after), old, { amount: 10 })).toBeNull()
  })
})
