import { describe, expect, it } from 'vitest'
import { allowanceUsedAt, estateParams, succession } from '../src/lib/estate.js'
import { availableAt, bareOwnershipReach, compareGiving, giftBeneficiaries, giftPlan, removeBeneficiary } from '../src/lib/estateGifts.js'

const TODAY = '2026-06-01'
// Famille fictive : deux enfants majeurs, un petit-enfant mineur ; donateur né en 1966
const settings = { status: 'single', children: [{ birthYear: 1995 }, { birthYear: 1998 }], grandchildren: [{ birthYear: 2020 }] }
const people = giftBeneficiaries(settings)

describe('bénéficiaires', () => {
  it('enfants puis petits-enfants', () => {
    expect(people.map((p) => p.key)).toEqual(['child-0', 'child-1', 'grandchild-0'])
  })

  it('retirer quelqu’un retire ses donations et renumérote les suivantes', () => {
    const gifts = [{ to: 'child-0', amount: 1 }, { to: 'child-1', amount: 2 }, { to: 'grandchild-0', amount: 3 }]
    expect(removeBeneficiary(gifts, 'child', 0)).toEqual([{ to: 'child-0', amount: 2 }, { to: 'grandchild-0', amount: 3 }])
  })
})

describe('ce qui est disponible', () => {
  it('abattement, don familial, logement tant qu’il est en vigueur', () => {
    const free = availableAt({ beneficiary: people[0], gifts: [], donorBirthYear: 1966, date: TODAY })
    expect(free).toEqual({ allowance: 100000, familyCash: 31865, housing: 100000, total: 231865 })
    expect(availableAt({ beneficiary: people[0], donorBirthYear: 1966, date: '2027-06-01' }).housing).toBe(0)
  })

  it('petit-enfant mineur : pas encore de don familial ni de don pour un logement', () => {
    const free = availableAt({ beneficiary: people[2], donorBirthYear: 1966, date: TODAY })
    expect([free.allowance, free.familyCash, free.housing]).toEqual([31865, 0, 0])
  })

  it('don familial : seulement avant 80 ans', () => {
    expect(availableAt({ beneficiary: people[0], donorBirthYear: 1940, date: TODAY }).familyCash).toBe(0)
  })

  it('une donation de moins de 15 ans réduit l’abattement, puis il se recharge', () => {
    const gifts = [{ date: '2020-03-01', to: 'child-0', kind: 'allowance', amount: 60000 }]
    expect(availableAt({ beneficiary: people[0], gifts, donorBirthYear: 1966, date: TODAY }).allowance).toBe(40000)
    expect(availableAt({ beneficiary: people[0], gifts, donorBirthYear: 1966, date: '2035-03-02' }).allowance).toBe(100000)
    expect(allowanceUsedAt(gifts, TODAY)).toEqual({ 'child-0': 60000 })
    expect(allowanceUsedAt([...gifts, { date: '2020-03-01', to: 'child-1', kind: 'familyCash', amount: 31865 }], TODAY)).toEqual({ 'child-0': 60000 })
  })
})

describe('le calendrier', () => {
  it('tout, dès que possible, à chaque recharge, jusqu’à l’horizon', () => {
    const plan = giftPlan({ beneficiaries: people, gifts: [], donorBirthYear: 1966, today: TODAY, horizonAge: 90 })
    expect(plan.horizon).toBe('2056-12-31')
    // Aujourd'hui (60 ans) : 100 000 + 31 865 par enfant, 31 865 au petit-enfant
    const now = plan.gifts.filter((gift) => gift.date === TODAY)
    expect(now.reduce((sum, gift) => sum + gift.amount, 0)).toBe(2 * 131865 + 31865)
    // Sa majorité (2038) : le don familial au petit-enfant ; 2041 : recharges (le donateur a 75 ans) ; 2056 : 90 ans, plus de don familial
    expect(plan.gifts.some((gift) => gift.date === '2038-01-01' && gift.to === 'grandchild-0' && gift.kind === 'familyCash')).toBe(true)
    const in2056 = plan.gifts.filter((gift) => gift.date === '2056-06-01')
    expect(in2056.every((gift) => gift.kind === 'allowance')).toBe(true)
    expect(plan.byYear[0].values['child-0']).toBe(131865)
  })

  it('dans la limite de ce que tu peux donner', () => {
    const plan = giftPlan({ beneficiaries: people, donorBirthYear: 1966, today: TODAY, budget: 150000 })
    expect(plan.total).toBe(150000)
    expect(giftPlan({ beneficiaries: people, donorBirthYear: null, today: TODAY })).toBeNull()
  })

  it('nue-propriété : l’abattement couvre plus', () => {
    const reach = bareOwnershipReach(100000, 65)
    expect(reach.usufruct).toBe(0.4)
    expect(reach.value).toBeCloseTo(166666.67, 1)
  })

  it('donner selon le calendrier fait baisser les droits', () => {
    const totals = { estate: 2000000, residence: 0, dutreil: 0, insurance: [] }
    const plan = giftPlan({ beneficiaries: people, donorBirthYear: 1966, today: TODAY, horizonAge: 90, budget: totals.estate })
    const c = compareGiving({ settings, totals, plan })
    expect(c.planned.tax).toBeLessThan(c.atDeath.tax)
    expect(c.saving).toBeCloseTo(c.atDeath.tax - c.planned.tax, 6)
    expect(c.familyPlanned).toBeCloseTo(c.planned.net + plan.total, 6)
    // Au décès, les donations au titre de l'abattement de moins de 15 ans réduisent celui de la succession
    const params = estateParams({ ...settings, gifts: plan.gifts }, { totals, today: plan.horizon })
    expect(params.allowanceUsed['child-0']).toBe(100000)
    expect(succession(params).heirs[0].allowance).toBe(0)
  })
})
