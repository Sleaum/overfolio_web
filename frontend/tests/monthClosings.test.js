import { describe, expect, it } from 'vitest'
import { annualReview, defaultYear, reviewYears } from '../src/lib/annualReview.js'
import { closingMonth, monthClosings } from '../src/lib/dates.js'
import { flowSummary } from '../src/lib/flowSummary.js'
import { monthBridge } from '../src/lib/monthBridge.js'
import { computeReturns, periodPoints, readWealth } from '../src/lib/returns.js'
import { periodChanges } from '../src/lib/snapshot.js'

const pairs = (isos) => monthClosings(isos).map(({ key, iso }) => `${key} ${iso}`)
const pad = (n) => String(n).padStart(2, '0')

// Prix inventé : +1 % par mois civil, +10 % en décembre 2025, à rythme constant dans le mois
function price(iso) {
  let value = 100
  const day = new Date('2024-11-01T00:00:00Z')
  for (const end = new Date(`${iso}T00:00:00Z`); day < end; day.setUTCDate(day.getUTCDate() + 1)) {
    const [y, m] = [day.getUTCFullYear(), day.getUTCMonth()]
    value *= (y === 2025 && m === 11 ? 1.1 : 1.01) ** (1 / new Date(Date.UTC(y, m + 1, 0)).getUTCDate())
  }
  return value
}

/** history avec un relevé par mois, de novembre 2024 à janvier 2026, le jour `day` (ou le dernier du mois : 'end'). */
function monthly(day) {
  const rows = Array.from({ length: 15 }, (_, i) => {
    const [y, m] = [2024 + Math.floor((10 + i) / 12), (10 + i) % 12]
    const Date_ = `${y}-${pad(m + 1)}-${pad(day === 'end' ? new Date(Date.UTC(y, m + 1, 0)).getUTCDate() : day)}`
    return { Date: Date_, Asset: 'public equity', Instrument: 'ETF Monde', 'Assets Master Currency': price(Date_) * 100 }
  })
  return { columns: ['Date', 'Asset', 'Instrument', 'Assets Master Currency'], types: {}, rows }
}

describe('monthClosings', () => {
  it('un relevé du 1er au 15 clôt le mois d’avant, les autres leur mois', () => {
    expect(['2026-01-01', '2026-01-05', '2026-01-15', '2026-01-16', '2026-01-31', '2026-03-05'].map(closingMonth)).toEqual([
      '2025-12', '2025-12', '2025-12', '2026-01', '2026-01', '2026-02',
    ])
  })

  it('un relevé par mois, quel que soit son jour : aucun n’est perdu', () => {
    expect(pairs(['2025-11-05', '2025-12-05', '2026-01-05'])).toEqual(['2025-10 2025-11-05', '2025-11 2025-12-05', '2025-12 2026-01-05'])
    expect(pairs(['2025-11-30', '2025-12-31', '2026-01-31'])).toEqual(['2025-11 2025-11-30', '2025-12 2025-12-31', '2026-01 2026-01-31'])
    expect(pairs(['2025-11-16', '2025-12-14', '2026-01-17'])).toEqual(['2025-11 2025-11-16', '2025-12 2025-12-14', '2026-01 2026-01-17'])
    expect(pairs(['2025-10-20', '2025-11-20', '2025-12-03'])).toEqual(['2025-10 2025-10-20', '2025-11 2025-11-20', '2025-12 2025-12-03'])
  })

  it('deux relevés pour un mois : le plus proche du changement de mois ; l’autre compte pour le sien s’il est libre', () => {
    expect(pairs(['2025-11-30', '2025-12-14'])).toEqual(['2025-11 2025-11-30', '2025-12 2025-12-14'])
    expect(pairs(['2025-12-05', '2025-12-12'])).toEqual(['2025-11 2025-12-05', '2025-12 2025-12-12'])
    expect(pairs(['2025-11-30', '2025-12-14', '2025-12-31'])).toEqual(['2025-11 2025-11-30', '2025-12 2025-12-31'])
    expect(pairs(['2025-11-20', '2025-12-03', '2025-12-22'])).toEqual(['2025-11 2025-12-03', '2025-12 2025-12-22'])
    expect(pairs(['2025-12-20', '2025-12-31', '2026-01-02'])).toEqual(['2025-12 2025-12-31', '2026-01 2026-01-02'])
  })
})

describe('monthClosings, sur des dates au hasard', () => {
  it('un relevé par mois au plus, dans l’ordre, et la dernière date toujours gardée', () => {
    let seed = 11
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let run = 0; run < 500; run += 1) {
      const isos = Array.from({ length: 1 + Math.floor(random() * 12) }, () => `2025-${pad(1 + Math.floor(random() * 6))}-${pad(1 + Math.floor(random() * 28))}`)
      const closings = monthClosings(isos)
      const sorted = [...closings].sort((a, b) => (a.iso < b.iso ? -1 : 1))
      expect(closings.map(({ iso }) => iso), isos.join()).toEqual(sorted.map(({ iso }) => iso))
      expect(new Set(closings.map(({ key }) => key)).size).toBe(closings.length)
      expect(closings.every(({ key, iso }) => key === iso.slice(0, 7) || key === closingMonth(iso)), isos.join()).toBe(true)
      expect(closings.at(-1).iso).toBe([...isos].sort().at(-1))
    }
  })
})

describe('Une année va d’un changement d’année à l’autre', () => {
  it('Annual review : même performance avec des relevés du 1er, du 5 ou de fin de mois, à 0,5 point près', () => {
    const expected = price('2026-01-01') / price('2025-01-01') - 1
    for (const day of [1, 5, 'end']) {
      const review = annualReview(monthly(day), null, '2025')
      expect(review.complete, String(day)).toBe(true)
      expect(Math.abs(review.returns.twr - expected), String(day)).toBeLessThan(0.005)
    }
    expect(annualReview(monthly(5), null, '2025').start.iso).toBe('2025-01-05')
  })

  it('Performance : décembre va jusqu’au relevé du 5 janvier, et l’année 2025 le compte', () => {
    const { points } = readWealth(monthly(5))
    const returns = computeReturns(points, [])
    const december = returns.steps.find((step) => step.key === '2025-12')
    expect([december.from, december.to]).toEqual(['2025-12-05', '2026-01-05'])
    expect(december.rate).toBeCloseTo(price('2026-01-05') / price('2025-12-05') - 1, 10)
    const year = returns.years.find((entry) => entry.year === '2025')
    expect([year.from, year.to, year.partial]).toEqual(['2025-01-05', '2026-01-05', false])
    expect(periodPoints(points, '2025-01', '2025-12')[0].iso).toBe('2025-01-05')
  })

  it('Annual review : 2025 est une année terminée dès le relevé du 5 janvier 2026', () => {
    const { points } = readWealth(monthly(5))
    expect(defaultYear(reviewYears(points), points, '2026-01-06')).toBe('2025')
  })
})

describe('« Cette année » et « Ce mois-ci » partent du même relevé que Performance', () => {
  const history = monthly(5)

  it('Snapshot', () => {
    const changes = periodChanges(history, '2025-12-22', price('2025-12-22') * 100)
    expect([changes.year.since, changes.month.since]).toEqual(['2025-01-05', '2025-12-05'])
  })

  it('Snapshot : pas encore de relevé pour clore le mois d’avant, le dernier connu sert', () => {
    expect(periodChanges(history, '2025-12-03', 12000).month.since).toBe('2025-11-05')
  })

  it('pont du mois et chiffres clés de Flow', () => {
    expect(monthBridge(history, null, '2025-12-22', 13000).start.iso).toBe('2025-12-05')
    expect(flowSummary(history, null, { year: '2025' }).start.iso).toBe('2025-01-05')
  })
})
