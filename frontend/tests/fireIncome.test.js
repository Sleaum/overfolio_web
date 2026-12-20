import { describe, expect, it } from 'vitest'
import { incomeCoverage } from '../src/lib/fireIncome.js'

// Revenus fictifs : un dividende par trimestre et un loyer par mois, sur deux ans
const entries = []
for (const year of [2025, 2026]) {
  for (let month = 1; month <= 12; month += 1) {
    const key = `${year}-${String(month).padStart(2, '0')}`
    entries.push({ iso: `${key}-05`, kind: 'rents', amount: year === 2026 ? 600 : 500, source: 'Studio' })
    if (month % 3 === 0) entries.push({ iso: `${key}-15`, kind: 'dividends', amount: 300, source: 'ETF' })
  }
}

describe('ce que tes revenus couvrent', () => {
  it('12 derniers mois entiers, sans le mois en cours ; part de tes dépenses', () => {
    const c = incomeCoverage(entries, '2026-12-20', 36000)
    expect(c.from).toBe('2025-12')
    expect(c.to).toBe('2026-11')
    expect(c.total).toBe(500 + 300 + 11 * 600 + 3 * 300) // déc. 2025 (loyer et dividende), puis 11 mois de 2026
    expect(c.coverage).toBeCloseTo(c.total / 36000, 10)
    expect(c.kinds.map((k) => k.kind)).toEqual(['dividends', 'rents'])
    expect(c.months).toHaveLength(12)
    expect(c.months[0]).toEqual({ key: '2025-12', total: 800 })
    expect(c.monthlyExpenses).toBe(3000)
  })

  it('un an plus tôt : seulement s’il y a des revenus avant la période', () => {
    const c = incomeCoverage(entries, '2026-12-20', 36000)
    expect(c.previous).toBe(11 * 500 + 3 * 300) // janv. à nov. 2025
    expect(c.previousCoverage).toBeCloseTo(c.previous / 36000, 10)
    expect(incomeCoverage(entries, '2026-01-10', 36000).previous).toBeNull()
  })

  it('rien sur la période : null', () => {
    expect(incomeCoverage(entries, '2030-01-01', 36000)).toBeNull()
    expect(incomeCoverage([], '2026-12-20', 36000)).toBeNull()
  })
})
