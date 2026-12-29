import { describe, expect, it } from 'vitest'
import { YEARS, incomeTax, netPensions, netSalary, taxableIncome } from '../src/lib/taxes/rules.js'
import { TAX_FIELDS, cleanTaxes } from '../src/lib/taxSettings.js'

const alone = { parts: 1, couple: false }
const pair = { parts: 2, couple: true }

describe('impôt sur le revenu en France', () => {
  it('barème par tranche : 40 000 € pour une part', () => {
    expect(incomeTax(40000, alone, YEARS[2026]).tax).toBeCloseTo(4952.25, 2) // 2 021,25 + 2 931
    expect(incomeTax(40000, alone, YEARS[2025]).tax).toBeCloseTo(5103.99, 2)
    expect(incomeTax(40000, alone, YEARS[2026]).bracket).toBe(0.3)
  })

  it('décote : l’exemple de l’administration (couple, 2 250 € avant décote, 1 785 € après)', () => {
    const income = 2 * (11600 + 1125 / 0.11)
    const result = incomeTax(income, pair, YEARS[2025])
    expect(result.tax + result.decote).toBeCloseTo(2250, 2)
    expect(Math.round(result.tax)).toBe(1785)
    expect(incomeTax(11600, alone, YEARS[2025]).tax).toBe(0)
  })

  it('demi-parts : avantage plafonné, quart de part au prorata, jamais moins que la part de base', () => {
    const rules = YEARS[2025]
    const base = incomeTax(200000, pair, rules).tax
    expect(base - incomeTax(200000, { parts: 2.5, couple: true }, rules).tax).toBeCloseTo(1807, 2)
    expect(base - incomeTax(200000, { parts: 2.25, couple: true }, rules).tax).toBeCloseTo(903.5, 2)
    expect(incomeTax(200000, { parts: 2.5, couple: true }, rules).capped).toBe(true)
    expect(incomeTax(50000, { parts: 1, couple: true }, rules).tax).toBe(incomeTax(50000, pair, rules).tax)
  })

  it('déduction de 10 % ou frais réels, minimum et plafond', () => {
    const rules = YEARS[2025]
    expect(netSalary(30000, null, rules)).toBe(27000)
    expect(netSalary(30000, 5000, rules)).toBe(25000)
    expect(netSalary(2000, null, rules)).toBe(1491)
    expect(netSalary(300, null, rules)).toBe(0)
    expect(netSalary(200000, null, rules)).toBe(200000 - 14555)
    expect(netPensions([20000, 30000], YEARS[2026])).toBe(49000) // plafond de 1 000 € par foyer
    expect(netPensions([20000, 30000], rules)).toBe(50000 - 4439)
  })

  it('revenu imposable : rien sans saisie, conjoint compté seulement en couple', () => {
    const rules = YEARS[2025]
    expect(taxableIncome({ parts: 2 }, rules)).toBeNull()
    expect(taxableIncome({ salary1: 0 }, rules)).toBe(0)
    expect(taxableIncome({ salary1: 30000, salary2: 20000 }, rules)).toBe(27000)
    expect(taxableIncome({ situation: 'couple', salary1: 30000, salary2: 20000 }, rules)).toBe(45000)
  })
})

describe('réglages de la page Taxes', () => {
  it('garde les champs valables, refuse le reste', () => {
    expect(cleanTaxes(null)).toEqual({ country: 'FR', years: {}, ignored: [] })
    expect(cleanTaxes({ years: { 2026: { parts: 1.25, salary1: 10, withheld: null } }, ignored: ['a', 'a'] })).toEqual({ country: 'FR', years: { 2026: { parts: 1.25, salary1: 10 } }, ignored: ['a'] })
    for (const bad of [[], { country: 'XX' }, { years: { 26: {} } }, { years: { 2026: { parts: 1.1 } } }, { years: { 2026: { salary1: -1 } } }, { years: { 2026: { other: 1 } } }, { ignored: [1] }]) {
      expect(cleanTaxes(bad), JSON.stringify(bad)).toBeNull()
    }
  })

  it('chaque champ a une case de la déclaration, ou une aide sans case', () => {
    expect(TAX_FIELDS.filter((field) => !field.code).map((field) => field.key)).toEqual(['bankSocial', 'credits'])
  })
})
