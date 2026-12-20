import { describe, expect, it } from 'vitest'
import { FIRE_DEFAULTS, annuity, bridgePlan, fireNumber, firePath, firePlan, monthAfter, monthsTo, realRate, savingsRateCurve } from '../src/lib/fire.js'

// Données fictives : 30 000 € de dépenses par an, 100 000 € de patrimoine financier, 1 000 € épargnés par mois
const base = { financial: 100000, expenses: 30000, monthly: 1000, rate: 5, inflation: 2, withdrawalRate: 4, birthYear: 1986, pensionAge: 64, partTime: null, today: '2026-12-20' }

describe('briques du calcul', () => {
  it('nombre FIRE : 25 fois les dépenses à 4 %, rendement réel', () => {
    expect(fireNumber(30000, 4)).toBe(750000)
    expect(fireNumber(30000, 3)).toBe(1000000)
    expect(realRate(5, 2)).toBeCloseTo(2.941, 3)
    expect(realRate(2, 2)).toBeCloseTo(0, 10)
    expect(FIRE_DEFAULTS).toMatchObject({ withdrawalRate: 4, inflation: 2, pensionAge: 64 })
  })

  it('mois pour atteindre un montant : sans rendement, déjà atteint, jamais', () => {
    expect(monthsTo({ start: 0, target: 12000, monthly: 1000, rate: 0 })).toBe(12)
    expect(monthsTo({ start: 50000, target: 40000, monthly: 0, rate: 0 })).toBe(0)
    expect(monthsTo({ start: 0, target: 1, monthly: 0, rate: 0 })).toBeNull()
    // Avec un rendement, plus tôt
    expect(monthsTo({ start: 0, target: 12000, monthly: 1000, rate: 10 })).toBe(12)
    expect(monthsTo({ start: 0, target: 120000, monthly: 1000, rate: 10 })).toBeLessThan(120)
  })

  it('trajectoire année par année et date après n mois', () => {
    const path = firePath({ start: 1000, monthly: 100, rate: 0, fromYear: 2026, years: 2 })
    expect(path).toEqual([{ year: 2026, value: 1000 }, { year: 2027, value: 2200 }, { year: 2028, value: 3400 }])
    expect(monthAfter('2026-12-20', 1)).toBe('2027-01')
    expect(monthAfter('2026-12-20', 0)).toBe('2026-12')
    expect(monthAfter('2026-12-20', null)).toBeNull()
  })
})

describe('firePlan', () => {
  it('paliers Lean, FIRE et Fat : montants, progression, date et âge', () => {
    const plan = firePlan(base)
    expect(plan.number).toBe(750000)
    expect(plan.levels.map((l) => [l.key, l.target])).toEqual([['lean', 562500], ['fire', 750000], ['fat', 1125000]])
    expect(plan.main.progress).toBeCloseTo(100000 / 750000, 10)
    expect(plan.levels[0].months).toBeLessThan(plan.main.months)
    expect(plan.levels[2].months).toBeGreaterThan(plan.main.months)
    expect(plan.main.date).toBe(monthAfter('2026-12-20', plan.main.months))
    expect(plan.age).toBe(40)
    expect(plan.main.age).toBeCloseTo(40 + plan.main.months / 12, 10)
  })

  it('leviers : épargner plus ou dépenser moins avance la date', () => {
    const { levers, main } = firePlan(base)
    expect(levers.more.months).toBeLessThan(main.months)
    expect(levers.more.gain).toBe(main.months - levers.more.months)
    expect(levers.less.number).toBe(675000)
    expect(levers.less.saved).toBe(250)
    expect(levers.less.gain).toBeGreaterThan(levers.more.gain) // 250 € de plus et un nombre plus bas
  })

  it('Coast FIRE : sans rendement réel, il vaut le nombre FIRE ; avec, il est plus bas et baisse avec le temps', () => {
    const flat = firePlan({ ...base, rate: 2, inflation: 2 })
    expect(flat.coast.target).toBeCloseTo(750000, 4)
    const plan = firePlan({ ...base, rate: 7, inflation: 0, monthly: 0 })
    expect(plan.coast.target).toBeCloseTo(750000 / 1.07 ** 24, 4)
    // Sans épargne, le capital et le palier se rapprochent au même rythme : jamais atteint s'il ne l'est pas déjà
    expect(plan.coast.months).toBeNull()
    expect(firePlan({ ...base, rate: 7, inflation: 0, financial: 200000 }).coast.months).toBe(0)
    expect(firePlan({ ...base, birthYear: null }).coast).toBeNull()
    expect(firePlan({ ...base, birthYear: 1950 }).coast).toBeNull() // déjà à la retraite
  })

  it('Barista FIRE : le temps partiel paie une partie des dépenses', () => {
    const plan = firePlan({ ...base, partTime: 1000 })
    expect(plan.barista.target).toBe(450000) // (30 000 − 12 000) / 4 %
    expect(plan.barista.months).toBeLessThan(plan.main.months)
    expect(firePlan({ ...base, partTime: 3000 }).barista.target).toBe(0)
    expect(firePlan(base).barista).toBeNull()
  })
})

describe('taux d’épargne et années jusqu’à l’indépendance', () => {
  it('plus le taux est haut, moins il faut d’années', () => {
    const curve = savingsRateCurve({ income: 4000, financial: 0, rates: [0.1, 0.3, 0.5, 0.7], rate: 5, inflation: 2, withdrawalRate: 4 })
    const years = curve.map((p) => p.years)
    expect(years.every((y, i) => i === 0 || y < years[i - 1])).toBe(true)
    expect(curve[0].rate).toBe(0.1)
    expect(savingsRateCurve({ income: 4000, financial: 0, rates: [0], rate: 5, inflation: 2, withdrawalRate: 4 })[0].years).toBeNull()
  })
})

describe('le pont jusqu’à la retraite', () => {
  // Sans rendement réel ni épargne, pour des montants faciles à vérifier : 40 ans, retraite à 64 ans
  const flat = { ...base, rate: 2, inflation: 2, monthly: 0, pension: 1000 }

  it('valeur actuelle d’une suite de dépenses', () => {
    expect(annuity(10000, 3, 0)).toBe(30000)
    expect(annuity(10000, 1, 10)).toBeCloseTo(10000 / 1.1, 6)
    expect(annuity(10000, 0, 5)).toBe(0)
  })

  it('pension : après la retraite, le capital ne complète que le reste ; avant, il paie tout', () => {
    const plan = bridgePlan(flat)
    expect(plan.share).toBeCloseTo(0.4, 10) // 12 000 / 30 000
    expect(plan.rest).toBe(18000)
    expect(plan.after).toBe(450000) // 18 000 / 4 %
    expect(plan.needNow).toBeCloseTo(24 * 30000 + 450000, 4) // 24 ans de pont, puis le complément
    expect(plan.months).toBeNull() // sans épargne ni rendement, jamais
  })

  it('avec de l’épargne : on arrête plus tôt qu’avec le seul nombre FIRE', () => {
    const plan = bridgePlan({ ...base, monthly: 2000, pension: 1500 })
    expect(plan.months).toBeGreaterThan(0)
    expect(plan.gain).toBeGreaterThan(0)
    expect(plan.bridgeYears).toBeCloseTo(64 - plan.age, 6)
    expect(plan.bridgeCost).toBeGreaterThan(0)
  })

  it('une pension qui couvre tout : seul le pont compte ; sans âge ou sans pension, rien', () => {
    expect(bridgePlan({ ...flat, pension: 3000 }).after).toBe(0)
    expect(bridgePlan({ ...flat, birthYear: null })).toBeNull()
    expect(bridgePlan({ ...flat, pension: 0 })).toBeNull()
  })
})
