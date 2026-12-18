import { describe, expect, it } from 'vitest'
import { performanceByGroup } from '../src/lib/charts/subAssetPerformance.js'

// history : un relevé le 1er décembre ; positions actuelles (mois prochain) le 17 décembre
const COLUMNS = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Quantity', 'Assets Master Currency']
const row = (date, instrument, amount) => ({ Date: date, Asset: 'stock', 'Sub Asset': 'stock', Instrument: instrument, Envelope: 'CTO', Quantity: 1, 'Assets Master Currency': amount })
const table = (dayChanges = null) => ({
  columns: COLUMNS,
  rows: [row('2026-12-01', 'Apple', 1000), row('2026-12-01', 'Total', 500), row('2027-01-01', 'Apple', 1160), row('2027-01-01', 'Total', 480)],
  projection: { date: '2027-01-01', source_date: '2026-12-17', rows: 2 },
  day_changes: dayChanges,
})

describe('« 1 jour » : variation du jour Yahoo Finance (day_changes)', () => {
  it('sans variation Yahoo, garde l’estimation entre les relevés', () => {
    const { groups, yahoo } = performanceByGroup(table(), [1])
    expect(yahoo).toBeNull()
    // prix du 16 estimés en ligne droite entre le 1er et le 17 : 1150 et 481,25
    expect(groups[0].changes[0]).toBeCloseTo((1640 / 1631.25 - 1) * 100, 6)
  })

  it('avec une variation Yahoo par ligne, le groupe suit ces variations, à quantités constantes', () => {
    const quotes = {
      'apple|cto|': { symbol: 'AAPL', pct: -1, currency: 'USD', time: '2026-12-17T20:00:00+00:00' },
      'total|cto|': { symbol: 'TTE.PA', pct: 2, currency: 'EUR', time: '2026-12-17T16:30:00+00:00' },
    }
    const { groups, yahoo } = performanceByGroup(table(quotes), [1, 30])
    const before = 1160 / 0.99 + 480 / 1.02
    expect(groups[0].changes[0]).toBeCloseTo((1640 / before - 1) * 100, 6)
    expect(yahoo).toEqual({ time: '2026-12-17T20:00:00+00:00', count: 2, others: [] })
  })

  it('les lignes sans variation Yahoo sont estimées et nommées ; les autres périodes ne changent pas', () => {
    const quotes = { 'apple|cto|': { symbol: 'AAPL', pct: -1, currency: 'USD', time: '2026-12-17T20:00:00+00:00' } }
    const withQuotes = performanceByGroup(table(quotes), [1, 10])
    const without = performanceByGroup(table(), [1, 10])
    expect(withQuotes.yahoo.others).toEqual(['Total'])
    expect(withQuotes.groups[0].changes[1]).toBeCloseTo(without.groups[0].changes[1], 9)
  })
  it('une ligne achetée depuis le dernier relevé est comptée sur « 1 jour » si Yahoo a sa variation', () => {
    const data = table({ 'tesla|cto|': { symbol: 'TSLA', pct: 5, currency: 'USD', time: '2026-12-17T20:00:00+00:00' } })
    data.rows = [...data.rows, row('2027-01-01', 'Tesla', 210)]
    const { groups, missing } = performanceByGroup(data, [1, 10])
    expect(missing).toEqual([[10, ['Tesla (CTO)']]]) // toujours sans prix de départ sur 10 jours
    const before = 1150 + 481.25 + 210 / 1.05
    expect(groups[0].changes[0]).toBeCloseTo(((1640 + 210) / before - 1) * 100, 6)
  })

  it('« 1 jour » n’est « estimé » que si une ligne n’a pas de variation Yahoo', () => {
    const apple = { symbol: 'AAPL', pct: -1, currency: 'USD', time: '2026-12-17T20:00:00+00:00' }
    const total = { symbol: 'TTE.PA', pct: 2, currency: 'EUR', time: '2026-12-17T16:30:00+00:00' }
    expect(performanceByGroup(table(), [1]).estimated[0]).toEqual({ before: '2026-12-01', after: '2026-12-17' })
    expect(performanceByGroup(table({ 'apple|cto|': apple, 'total|cto|': total }), [1]).estimated[0]).toBeNull()
    expect(performanceByGroup(table({ 'apple|cto|': apple }), [1]).estimated[0]).not.toBeNull()
  })

  it('une ligne sans variation Yahoo part du prix gardé la veille (price_days)', () => {
    const data = table({ 'apple|cto|': { symbol: 'AAPL', pct: -1, currency: 'USD', time: '2026-12-17T20:00:00+00:00' } })
    data.price_days = { keys: ['total|cto|'], days: [{ date: '2026-12-16', prices: [490] }] }
    const { groups, estimated, yahoo } = performanceByGroup(data, [1])
    expect(yahoo.others).toEqual(['Total'])
    expect(groups[0].changes[0]).toBeCloseTo((1640 / (1160 / 0.99 + 490) - 1) * 100, 6)
    expect(estimated[0]).toBeNull()
  })

  it('donne le gain ou la perte en montant, et le total de chaque période', () => {
    const quotes = {
      'apple|cto|': { symbol: 'AAPL', pct: -1, currency: 'USD', time: '2026-12-17T20:00:00+00:00' },
      'total|cto|': { symbol: 'TTE.PA', pct: 2, currency: 'EUR', time: '2026-12-17T16:30:00+00:00' },
    }
    const { groups, total } = performanceByGroup(table(quotes), [1])
    const gain = 1160 - 1160 / 0.99 + (480 - 480 / 1.02)
    expect(groups[0].gains[0]).toBeCloseTo(gain, 6)
    // Un seul groupe ici : le total est ce groupe
    expect(total.gains[0]).toBeCloseTo(gain, 6)
    expect(total.changes[0]).toBeCloseTo(groups[0].changes[0], 9)
    expect(total.amount).toBe(1640)
  })
})
