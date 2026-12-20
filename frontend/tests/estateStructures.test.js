import { describe, expect, it } from 'vitest'
import { bracketTax, succession } from '../src/lib/estate.js'
import { rule } from '../src/lib/estateRules.js'
import { bareGiftSaving, paidYears } from '../src/lib/estateStructures.js'

const TODAY = '2026-12-20'
const brackets = rule('fr.directLine.brackets', { date: TODAY })
// Patrimoine et famille fictifs
const params = { estate: 1500000, status: 'single', children: [{}, {}], allowanceUsed: {}, today: TODAY }

describe('montages', () => {
  it('nue-propriété des parts : droits de donation, puis succession sans les parts', () => {
    const r = bareGiftSaving(params, { amount: 600000, donorAge: 65 })
    // Usufruit à 65 ans : 40 % ; 360 000 € donnés, 180 000 € par enfant, 80 000 € taxés chacun
    expect(r.usufruct).toBe(0.4)
    expect(r.bare).toBe(360000)
    expect(r.giftTax).toBeCloseTo(2 * bracketTax(80000, brackets), 2)
    // La succession, sans les parts et sans abattement (pris par la donation de moins de 15 ans)
    const after = succession({ ...params, estate: 900000, allowanceUsed: { 'child-0': 100000, 'child-1': 100000 } })
    expect(r.after).toBe(after.tax)
    expect(r.saving).toBeCloseTo(succession(params).tax - r.giftTax - after.tax, 2)
    expect(r.saving).toBeGreaterThan(0)
  })

  it('sans enfant, sans âge ou sans montant : pas de calcul', () => {
    expect(bareGiftSaving({ ...params, children: [] }, { amount: 1, donorAge: 60 })).toBeNull()
    expect(bareGiftSaving(params, { amount: 1, donorAge: null })).toBeNull()
    expect(bareGiftSaving(params, { amount: 0, donorAge: 60 })).toBeNull()
  })

  it('années que l’économie paie le montage', () => {
    expect(paidYears(30000, 2000)).toBe(15)
    expect(paidYears(0, 2000)).toBeNull()
    expect(paidYears(30000, 0)).toBeNull()
  })
})
