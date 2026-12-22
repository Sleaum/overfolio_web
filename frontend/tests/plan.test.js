// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { addMonths } from '../src/lib/dates.js'
import { mergeGoal } from '../src/lib/goal.js'
import { PLAN_DEFAULTS, futureValue, neededMonthly, parsePlanNumber, planPatch, priceLevel, resolvePlan } from '../src/lib/plan.js'
import { projectPath, projectRuns } from '../src/lib/projection.js'
import { simulate } from '../src/lib/simulation.js'
import { buildPlan, projectTotals } from '../src/lib/target.js'

const from = '2026-01-15'
const sheet = { start: 100000, average: 700, goal: null }
const resolve = (goal, more = {}) => resolvePlan({ goal, currency: 'EUR', sheet, from, ...more })

describe('resolvePlan : une seule lecture du plan', () => {
  it('prend ce que tu as réglé, puis ta feuille, puis les mêmes valeurs par défaut partout', () => {
    const plan = resolve({ amount: 400000, date: '2040-06-30', monthly: 800, currency: 'EUR' })
    expect(plan).toMatchObject({ amount: 400000, date: '2040-06-30', monthly: 800, start: 100000, source: 'today', solved: null })
    expect(plan).toMatchObject({ rate: PLAN_DEFAULTS.rate, inflation: PLAN_DEFAULTS.inflation, withdrawalRate: PLAN_DEFAULTS.withdrawalRate })
    expect(plan.origin).toMatchObject({ amount: 'mine', start: 'sheet', rate: 'default' })
    expect(resolve({ amount: 400000 }).monthly).toBe(700) // moyenne de inout
  })

  it('lit les anciens réglages de FIRE et de Target tant que le plan ne les a pas', () => {
    const legacy = { inflation: 3, withdrawalRate: 3.5, rate: 6, monthly: 900, date: '2045-12-31' }
    expect(resolve({}, { legacy })).toMatchObject({ inflation: 3, withdrawalRate: 3.5, rate: 6, monthly: 900, date: '2045-12-31' })
    expect(resolve({ inflation: 1, rate: 4 }, { legacy })).toMatchObject({ inflation: 1, rate: 4 })
  })

  it('ignore les montants gardés dans une autre devise et une date passée', () => {
    const plan = resolve({ amount: 400000, monthly: 800, start: 5, date: '2020-01-01', currency: 'USD' })
    expect(plan).toMatchObject({ monthly: 700, start: 100000, date: '2041-01-15' })
  })

  it('ramène une ligne d’objectif de history à sa valeur d’aujourd’hui', () => {
    const plan = resolve({}, { sheet: { ...sheet, goal: { iso: '2036-01-15', amount: 300000 } } })
    expect(plan.date).toBe('2036-01-15')
    expect(plan.amount).toBe(Math.round(300000 / 1.02 ** 10))
    expect(plan.origin.amount).toBe('sheet')
  })
})

describe('le champ laissé vide', () => {
  const base = { amount: 400000, date: '2040-12-31', monthly: 800, rate: 5, inflation: 2, currency: 'EUR' }

  it('montant : ce que donnent le départ et les versements au rendement réel', () => {
    const plan = resolve({ ...base, amount: undefined, solve: 'amount' })
    const path = projectTotals({ today: 100000, monthly: 800, rate: plan.real, fromYear: 2026, toYear: 2040, start: from, end: '2040-12-31' })
    expect(plan.solved).toBe('amount')
    expect(plan.amount).toBeCloseTo(path.at(-1).total, -1) // la même somme que Target
  })

  it('versement et date se retrouvent l’un l’autre', () => {
    const monthly = resolve({ ...base, solve: 'monthly' })
    expect(monthly.origin.monthly).toBe('solved')
    const date = resolve({ ...base, monthly: monthly.monthly, solve: 'date' })
    expect(date.date.slice(0, 7)).toBe('2040-12')
  })

  it('versement nul quand le départ suffit ; pas de date quand 100 ans ne suffisent pas', () => {
    expect(resolve({ ...base, amount: 50000, solve: 'monthly' }).monthly).toBe(0)
    const never = resolve({ ...base, amount: 1e9, monthly: 0, solve: 'date' })
    expect(never).toMatchObject({ date: null, unreachable: true, months: 0 })
  })

  it('sans montant visé nulle part, le montant se calcule', () => {
    expect(resolve({ monthly: 800 }).solved).toBe('amount')
    expect(resolve({}, { sheet: { start: null, average: null, goal: null } })).toMatchObject({ solved: 'amount', amount: 0, start: 0 })
  })

  it('planPatch : vider un champ le fait calculer, et fige celui qui l’était', () => {
    const goal = { ...base, amount: undefined, solve: 'amount' }
    const plan = resolve(goal)
    const next = mergeGoal(goal, planPatch(goal, plan, 'monthly', null), 'EUR')
    expect(next).toMatchObject({ amount: plan.amount, solve: 'monthly' })
    expect(next.monthly).toBeUndefined()
    expect(planPatch(goal, plan, 'amount', 500000)).toEqual({ amount: 500000, solve: null })
    expect(planPatch(goal, plan, 'rate', null)).toEqual({ rate: null })
  })

  it('futureValue et neededMonthly sont inverses, rendement nul compris', () => {
    for (const rate of [0, 3, -2]) {
      const monthly = neededMonthly({ start: 1000, amount: 50000, rate, months: 120 })
      expect(futureValue({ start: 1000, monthly, rate, months: 120 })).toBeCloseTo(50000, 4)
    }
  })

  it('parsePlanNumber : vide, virgule, bornes', () => {
    expect(parsePlanNumber('rate', '')).toBeNull()
    expect(parsePlanNumber('rate', '4,25', 0.1)).toBe(4.3)
    expect(parsePlanNumber('withdrawalRate', '40', 0.1)).toBe(10)
  })
})

describe('monnaie d’aujourd’hui et monnaie courante : la même simulation', () => {
  const months = 120
  const level = priceLevel(2, months)

  it('projections à rendement fixe ou tiré', () => {
    const real = projectPath(() => 0.05, { start: 100000, contribution: 800, months, inflation: 0.02 })
    // En monnaie courante, le versement grandit chaque mois avec les prix
    let nominal = 100000
    for (let m = 1; m <= months; m++) nominal = nominal * 1.05 ** (1 / 12) + 800 * priceLevel(2, m)
    expect(real.final * level).toBeCloseTo(nominal, 4)
    expect(real.final).toBeCloseTo(futureValue({ start: 100000, monthly: 800, rate: (1.05 / 1.02 - 1) * 100, months }), 4)
    const runs = projectRuns(() => 0.05, { runs: 3, start: 100000, contribution: 800, months, goal: real.final - 1, inflation: 0.02 })
    expect(runs.goalChance).toBe(1)
  })

  it('Target : même somme finale et même plan d’actions, à la hausse des prix près', () => {
    const span = { fromYear: 2026, toYear: 2036, start: from, end: '2036-01-15' }
    const inReal = projectTotals({ today: 100000, monthly: 800, rate: (1.05 / 1.02 - 1) * 100, ...span }).at(-1).total
    const nominal = projectTotals({ today: 100000, monthly: 800, rate: 5, indexation: 2, ...span }).at(-1).total
    expect(nominal / inReal).toBeCloseTo(level, 6)
    const plan = buildPlan({ amounts: { fiat: 100000 }, target: { fiat: 50, crypto: 50 }, monthly: 800, rate: 5, indexation: 2, ...span })
    expect(Object.values(plan.final).reduce((sum, value) => sum + value, 0)).toBeCloseTo(nominal, 4)
  })

  it('versement négatif : un retrait qui suit les prix, dans la projection comme dans le plan d’actions', () => {
    const span = { fromYear: 2026, toYear: 2036, start: from, end: '2036-01-15' }
    const inReal = projectTotals({ today: 300000, monthly: -500, rate: (1.05 / 1.02 - 1) * 100, ...span }).at(-1)
    const nominal = projectTotals({ today: 300000, monthly: -500, rate: 5, indexation: 2, ...span }).at(-1)
    expect(inReal.total).toBeCloseTo(futureValue({ start: 300000, monthly: -500, rate: (1.05 / 1.02 - 1) * 100, months }), 4)
    expect(nominal.total / inReal.total).toBeCloseTo(level, 6)
    expect(inReal).toMatchObject({ contributions: 0, withdrawals: 60000 })
    const plan = buildPlan({ amounts: { fiat: 300000 }, target: { fiat: 100 }, monthly: -500, rate: 5, indexation: 2, ...span })
    expect(plan.final.fiat).toBeCloseTo(nominal.total, 4)
  })

  it('Monte Carlo sans volatilité retombe sur le calcul du plan', () => {
    const result = simulate({
      assets: [{ name: 'fiat', amount: 100000, mu: 0.05, sigma: 0, rho: 0, invest: true, fees: false }],
      contribution: 800, indexation: 0.02, inflation: 0.02, years: 10, runs: 2, fatTails: false,
    })
    expect(result.years.at(-1).real[2]).toBeCloseTo(futureValue({ start: 100000, monthly: 800, rate: (1.05 / 1.02 - 1) * 100, months }), 3)
  })

  it('addMonths garde le mois du plan', () => expect(addMonths(from, months)).toBe('2036-01-01'))
})
