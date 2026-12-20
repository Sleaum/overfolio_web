import { describe, expect, it } from 'vitest'
import { succession } from '../src/lib/estate.js'
import { lifestyle, requiredReturn, twoGenerations } from '../src/lib/estateDurability.js'

const TODAY = '2026-12-20'
// Famille et patrimoine fictifs
const params = { estate: 2000000, status: 'single', children: [{ common: true }, { common: true }], today: TODAY }
const result = succession(params)

describe('durabilité', () => {
  it('deux générations : les droits s’ajoutent, la famille garde moins', () => {
    const g = twoGenerations(params, result, 2)
    expect(g.today).toBe(2000000)
    expect(g.first.net).toBeCloseTo(2000000 - result.tax, 2)
    const kid = result.heirs[0].net
    const next = succession({ estate: kid, status: 'single', children: [{}, {}], today: TODAY })
    expect(g.second.tax).toBeCloseTo(2 * next.tax, 2)
    expect(g.second.net).toBeLessThan(g.first.net)
    expect(twoGenerations(params, { reason: 'noEstate' })).toBeNull()
  })

  it('rendement réel nécessaire', () => {
    expect(requiredReturn(1000000, 40000, 20)).toBe(0) // 800 000 € suffisent sans rendement
    const r = requiredReturn(500000, 40000, 30)
    // 40 000 € par an pendant 30 ans au taux trouvé valent 500 000 €
    expect((40000 * (1 - (1 + r) ** -30)) / r).toBeCloseTo(500000, 0)
    expect(requiredReturn(10000, 40000, 30)).toBeNull()
  })

  it('niveau de vie de chaque enfant, et simulation', () => {
    const rows = lifestyle(result, { expenses: 40000, inflation: 0.02, birthYears: [1996, null], thisYear: 2026, runs: 200 })
    expect(rows).toHaveLength(2)
    expect(rows[0].years).toBe(60) // 30 ans aujourd'hui, jusqu'à 90 ans
    expect(rows[1].years).toBe(40) // année de naissance inconnue
    expect(rows[0].cover).toBeCloseTo(rows[0].capital / 40000, 6)
    expect(rows[0].perpetual).toBeCloseTo(40000 / rows[0].capital, 6)
    expect(rows[0].success).toBeGreaterThanOrEqual(0)
    expect(rows[0].success).toBeLessThanOrEqual(1)
    expect(lifestyle(result, { expenses: 0, thisYear: 2026 })).toEqual([])
  })
})
