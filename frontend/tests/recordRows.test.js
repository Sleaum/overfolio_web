import { describe, expect, it } from 'vitest'
import { annualReview, wealthAt } from '../src/lib/annualReview.js'
import { monthlyRows, recordRows } from '../src/lib/charts/flowData.js'
import { computeReturns, readWealth } from '../src/lib/returns.js'
import { customChange, periodChanges } from '../src/lib/snapshot.js'

// Données inventées : un ETF (60 000) et un livret (40 000), 100 000 en tout à chaque relevé.
const COLUMNS = ['Date', 'Asset', 'Instrument', 'Quantity', 'Assets Master Currency', 'Liabilities Master Currency']
const etf = (Date, amount = 60000) => ({ Date, Asset: 'public equity', Instrument: 'ETF Monde', Quantity: 60, 'Assets Master Currency': amount, 'Liabilities Master Currency': null })
const cash = (Date, amount = 40000) => ({ Date, Asset: 'fiat', Instrument: 'Livret', Quantity: 1, 'Assets Master Currency': amount, 'Liabilities Master Currency': null })
const table = (rows, extra = {}) => ({ columns: COLUMNS, types: {}, rows, ...extra })
const total = (rows, iso) => rows.filter((row) => row.Date === iso).reduce((sum, row) => sum + row['Assets Master Currency'], 0)

// Un relevé par mois en 2025 ; ceux de juin et de décembre sont étalés sur deux jours
const months = Array.from({ length: 12 }, (_, i) => `2025-${String(i + 1).padStart(2, '0')}`)
const spread = table([
  etf('2024-12-04'),
  cash('2024-12-04'),
  ...months.flatMap((key) => [etf(`${key}-04`), cash(['2025-06', '2025-12'].includes(key) ? `${key}-05` : `${key}-04`)]),
])

describe('Un relevé étalé sur plusieurs jours compte en entier', () => {
  it('recordRows : les dates qui se complètent forment un relevé, à la dernière date', () => {
    const rows = recordRows(spread.rows, 'Date')
    expect(rows).toHaveLength(spread.rows.length)
    expect(total(rows, '2025-12-05')).toBe(100000)
    expect(rows.some((row) => row.Date === '2025-12-04')).toBe(false)
  })

  it('recordRows : à cheval sur deux mois aussi', () => {
    const rows = recordRows([etf('2025-11-30'), cash('2025-12-01')], 'Date')
    expect(total(rows, '2025-12-01')).toBe(100000)
  })

  it('recordRows : une ligne corrigée le lendemain ne compte qu’une fois, le reste du relevé est gardé', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ ...etf('2025-12-04', 100), Instrument: `Titre ${i}` }))
    const rows = recordRows([...many, { ...many[0], Date: '2025-12-05', 'Assets Master Currency': 150 }], 'Date')
    expect(total(rows, '2025-12-05')).toBe(650)
  })

  it('recordRows : deux relevés complets à quelques jours d’écart restent séparés', () => {
    const rows = [etf('2025-12-01'), cash('2025-12-01'), etf('2025-12-05', 61000)]
    const full = [...rows, cash('2025-12-05')]
    expect(recordRows(full, 'Date')).toEqual(full)
    expect(total(monthlyRows(full, 'Date'), '2025-12-05')).toBe(101000)
  })

  it('Performance : ni chute ni rebond', () => {
    const { points } = readWealth(spread)
    expect(points.every((point) => point.value === 100000)).toBe(true)
    const returns = computeReturns(points, [])
    expect([returns.twr, returns.maxDrawdown.depth, returns.volatility]).toEqual([0, 0, 0])
  })

  it('Performance : les positions actuelles ne se mélangent pas à un relevé des jours d’avant', () => {
    const rows = [...spread.rows, etf('2026-01-02'), { ...cash('2026-01-02'), Instrument: 'Livret vendu' }, etf('2026-02-01', 90000)]
    const history = table(rows, { projection: { date: '2026-02-01', source_date: '2026-01-06', rows: 1 } })
    expect(readWealth(history).points.at(-1)).toEqual({ iso: '2026-01-06', key: '2026-01', value: 90000 })
    expect(wealthAt(history, '2026-01-06').net).toBe(90000)
  })

  it('Snapshot : « Cette année » et « Depuis une date » partent du relevé entier', () => {
    expect(periodChanges(spread, '2026-01-20', 100000).year).toEqual({ fraction: 0, amount: 0, since: '2025-12-05' })
    expect(customChange(spread, '2026-01-20', 100000, '2025-06-10')).toEqual({ fraction: 0, amount: 0, since: '2025-06-05' })
  })

  it('Annual review : patrimoine d’arrivée entier', () => {
    const review = annualReview(spread, null, '2025')
    expect(review.end).toEqual({ iso: '2025-12-05', key: '2025-11', value: 100000 }) // relevé du 5 : il clôt novembre
    expect(review.wealth.end.net).toBe(100000)
    expect(review.returns.twr).toBe(0)
  })
})
