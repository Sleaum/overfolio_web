import { describe, expect, it } from 'vitest'
import { DAYS_PER_MONTH, spendingCost, timeTo } from '../src/lib/fireSpending.js'

// Sans rendement réel : 30 000 € de dépenses (nombre FIRE 750 000 €), 100 000 € placés, 2 000 € épargnés par mois
const base = { financial: 100000, expenses: 30000, monthly: 2000, rate: 2, inflation: 2, withdrawalRate: 4 }

describe('ce que coûte une dépense', () => {
  it('durée avec sa fraction de mois', () => {
    expect(timeTo({ start: 0, target: 1500, monthly: 1000 })).toBeCloseTo(1.5, 10)
    expect(timeTo({ start: 2000, target: 1000 })).toBe(0)
    expect(timeTo({ start: 0, target: 1 })).toBeNull()
  })

  it('une fois : 1 000 € reculent la date d’un demi-mois d’épargne', () => {
    const cost = spendingCost(base, 1000, false)
    expect(cost.before).toBeCloseTo(325, 6) // 650 000 € à épargner, 2 000 € par mois
    expect(cost.delay).toBeCloseTo(0.5, 6)
    expect(cost.days).toBeCloseTo(0.5 * DAYS_PER_MONTH, 6)
    expect(cost.number).toBe(750000)
  })

  it('chaque mois : le nombre FIRE monte et l’épargne baisse', () => {
    const cost = spendingCost(base, 100, true)
    expect(cost.number).toBe(780000) // (30 000 + 1 200) / 4 %
    expect(cost.after).toBeCloseTo(680000 / 1900, 6)
    expect(cost.delay).toBeGreaterThan(30)
  })

  it('sans montant : rien ; jamais atteint : pas de délai', () => {
    expect(spendingCost(base, 0)).toBeNull()
    expect(spendingCost({ ...base, monthly: 50 }, 100, true).delay).toBeNull()
  })
})
