import { describe, expect, it } from 'vitest'
import { performanceByGroup } from '../src/lib/charts/subAssetPerformance.js'

// history : un relevé le 1er décembre ; positions actuelles (mois prochain) le 17 décembre
const COLUMNS = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Quantity', 'Assets Master Currency']
const row = (date, amount) => ({ Date: date, Asset: 'commodities', 'Sub Asset': 'gold', Instrument: 'Or', Envelope: 'CTO', Quantity: 1, 'Assets Master Currency': amount })
const table = (priceDays = null) => ({
  columns: COLUMNS,
  rows: [row('2026-12-01', 2000), row('2027-01-01', 1800)],
  projection: { date: '2027-01-01', source_date: '2026-12-17', rows: 1 },
  price_days: priceDays,
})

describe('variation sur quelques jours : prix gardés chaque jour (price_days)', () => {
  it('sans prix gardés, « 1 jour » est une moyenne estimée entre le relevé et aujourd’hui', () => {
    const { groups, estimated } = performanceByGroup(table(), [1])
    // 2000 le 1er, 1800 le 17 : le 16 est estimé à 1812,5 ; -0,69 % sur « 1 jour », la baisse de 10 % ÷ 16 jours
    expect(groups[0].changes[0]).toBeCloseTo((1800 / 1812.5 - 1) * 100, 6)
    expect(estimated[0]).toEqual({ before: '2026-12-01', after: '2026-12-17' })
  })

  it('avec le prix gardé la veille, « 1 jour » est la vraie variation, sans « estimé »', () => {
    const { groups, estimated } = performanceByGroup(table({ keys: ['or|cto|'], days: [{ date: '2026-12-16', prices: [1810] }] }), [1])
    expect(groups[0].changes[0]).toBeCloseTo((1800 / 1810 - 1) * 100, 6)
    expect(estimated[0]).toBeNull()
  })

  it('un week-end sans synchronisation reste un départ connu (3 jours au plus)', () => {
    const days = [{ date: '2026-12-12', prices: [1900] }, { date: '2026-12-15', prices: [1820] }]
    const { estimated } = performanceByGroup(table({ keys: ['or|cto|'], days }), [3])
    expect(estimated[0]).toBeNull()
  })

  it('un prix gardé d’une autre ligne, ou le jour même, ne sert pas', () => {
    const days = [{ date: '2026-12-16', prices: [null] }, { date: '2026-12-17', prices: [1] }]
    const { estimated } = performanceByGroup(table({ keys: ['or|cto|'], days }), [1])
    expect(estimated[0]).toEqual({ before: '2026-12-01', after: '2026-12-17' })
    const other = performanceByGroup(table({ keys: ['autre||'], days: [{ date: '2026-12-16', prices: [1] }] }), [1])
    expect(other.estimated[0]).not.toBeNull()
  })
})

describe('« estimé » selon la période', () => {
  it('un mois entre deux relevés compte pour 30 jours, pas pour 365', () => {
    const rows = [row('2025-12-01', 1000), row('2026-01-01', 1100), row('2026-11-01', 1500), row('2026-12-01', 1600), row('2027-01-01', 1800)]
    const data = { ...table(), rows }
    const { estimated } = performanceByGroup(data, [20, 365])
    expect(estimated[0]).not.toBeNull() // départ le 27 novembre, entre le 1er novembre et le 1er décembre
    expect(estimated[1]).toBeNull() // départ le 17 décembre 2025 : même écart, mais sur un an
  })

  it('le total additionne les groupes, pondéré par les montants', () => {
    const data = table({ keys: ['or|cto|'], days: [{ date: '2026-12-16', prices: [1810] }] })
    data.rows = [...data.rows, { ...data.rows[0], 'Sub Asset': 'silver', Instrument: 'Argent', 'Assets Master Currency': 100 }, { ...data.rows[1], 'Sub Asset': 'silver', Instrument: 'Argent', 'Assets Master Currency': 120 }]
    data.price_days = { keys: ['or|cto|', 'argent|cto|'], days: [{ date: '2026-12-16', prices: [1810, 110] }] }
    const { groups, total } = performanceByGroup(data, [1])
    expect(groups.map((group) => group.gains[0])).toEqual([-10, 10])
    expect(total.gains[0]).toBeCloseTo(0, 9)
    expect(total.changes[0]).toBeCloseTo(((1800 + 120) / (1810 + 110) - 1) * 100, 9)
  })
})

