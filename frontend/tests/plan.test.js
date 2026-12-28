// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { addMonths } from '../src/lib/dates.js'
import { PLAN_DEFAULTS, parsePlanNumber, planSchedule, priceLevel, resolvePlan } from '../src/lib/plan.js'
import { projectPath, projectRuns } from '../src/lib/projection.js'
import { simulate } from '../src/lib/simulation.js'
import { projectTotals } from '../src/lib/target.js'

const from = '2026-01-15'
const sheet = { start: 100000, average: 700 }
const resolve = (goal, more = {}) => resolvePlan({ goal, currency: 'EUR', sheet, from, ...more })

/** Départ et versement au rendement `rate` (% par an) après `months` mois : la formule, pour vérifier les projections. */
function futureValue({ start, monthly, rate, months }) {
  const r = (1 + rate / 100) ** (1 / 12) - 1
  const growth = (1 + r) ** months
  return start * growth + (monthly * (growth - 1)) / r
}

describe('resolvePlan : une seule lecture du plan', () => {
  it('prend ce que tu as réglé, puis ta feuille, puis les mêmes valeurs par défaut partout', () => {
    const plan = resolve({ monthly: 800, currency: 'EUR' })
    expect(plan).toMatchObject({ monthly: 800, start: 100000, source: 'today' })
    expect(plan).toMatchObject({ rate: PLAN_DEFAULTS.rate, inflation: PLAN_DEFAULTS.inflation })
    expect(plan.origin).toMatchObject({ monthly: 'mine', start: 'sheet', rate: 'default', date: 'default' })
    expect(resolve({}).monthly).toBe(700) // moyenne de inout
  })

  it('lit les anciens réglages de FIRE et de Target tant que le plan ne les a pas', () => {
    const legacy = { inflation: 3, monthly: 900 }
    expect(resolve({}, { legacy })).toMatchObject({ inflation: 3, monthly: 900 })
    expect(resolve({ inflation: 1 }, { legacy })).toMatchObject({ inflation: 1 })
  })

  it('prend le rendement moyen dans tes hypothèses de marché, plus dans un ancien réglage', () => {
    expect(resolve({ rate: 9 }, { sheet: { ...sheet, rate: 4.2 } })).toMatchObject({ rate: 4.2 })
    expect(resolve({ rate: 9 }).rate).toBe(5)
  })

  it('ignore les montants gardés dans une autre devise', () => {
    expect(resolve({ monthly: 800, start: 5, currency: 'USD' })).toMatchObject({ monthly: 700, start: 100000 })
  })
})

describe('l’objectif : le début de la phase Consommation', () => {
  const fire = { birthYear: 1986, pensionAge: 64 } // retraite en 2050
  const zero = { start: 1000, average: 100, rate: 0 }

  it('à la retraite, le montant du graphique ; sans année de naissance, dans 15 ans', () => {
    const plan = resolve({}, { life: { fire } })
    expect(plan).toMatchObject({ date: '2050-01-01', months: 287 })
    expect(plan.origin.date).toBe('mine')
    const path = projectTotals({ today: 100000, monthly: 700, rate: plan.real, fromYear: 2026, toYear: 2080, start: from })
    expect(plan.amount).toBe(Math.round(path.find((point) => point.year === 2049).total))
    expect(resolve({}).date).toBe('2041-01-01')
  })

  it('commence au repère ②, même avant la retraite, et compte la fin des versements', () => {
    const life = { fire, target: { monthlyEnd: 2027, withdrawalStart: 2048 }, need: 120 }
    const plan = resolve({ inflation: 0 }, { sheet: zero, life })
    // 23 versements jusqu'à la fin de 2027, et pas encore de dépenses
    expect(plan).toMatchObject({ date: '2048-01-01', amount: 1000 + 23 * 100 })
    const schedule = planSchedule(plan.flows)
    expect(schedule).toHaveLength(263)
    expect([schedule[22], schedule[23], schedule[262]]).toEqual([100, 0, 0])
    // Hausse du versement : tous les douze mois, dans le montant du plan aussi
    const rising = resolve({ inflation: 0, monthlyGrowth: 10 }, { sheet: zero, life })
    expect(planSchedule(rising.flows)[11]).toBeCloseTo(100)
    expect(planSchedule(rising.flows)[12]).toBeCloseTo(110)
    expect(rising.amount).toBe(1000 + 12 * 100 + 11 * 110)
    // Les méthodes de Projection avancent avec les mêmes montants
    expect(projectPath(() => 0, { start: plan.start, contribution: schedule, months: plan.months }).final).toBeCloseTo(plan.amount, 6)
  })

  it('des retraits qui commencent après la retraite : la consommation commence avec eux', () => {
    expect(resolve({}, { life: { fire, target: { withdrawalStart: 2055 } } }).date).toBe('2055-01-01')
  })

  it('phase déjà commencée : plus d’objectif, et 15 ans de projection', () => {
    const plan = resolve({}, { life: { fire: { birthYear: 1950 }, target: { withdrawalStart: 2020 } } })
    expect(plan).toMatchObject({ months: 0, amount: 100000 })
    expect(plan.flows).toHaveLength(180)
  })

  it('parsePlanNumber : vide, virgule, bornes', () => {
    expect(parsePlanNumber('rate', '')).toBeNull()
    expect(parsePlanNumber('rate', '4,25', 0.1)).toBe(4.3)
    expect(parsePlanNumber('inflation', '40', 0.1)).toBe(20)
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

  it('cible : même somme finale, à la hausse des prix près', () => {
    const span = { fromYear: 2026, toYear: 2036, start: from, end: '2036-01-15' }
    const inReal = projectTotals({ today: 100000, monthly: 800, rate: (1.05 / 1.02 - 1) * 100, ...span }).at(-1).total
    const nominal = projectTotals({ today: 100000, monthly: 800, rate: 5, indexation: 2, ...span }).at(-1).total
    expect(nominal / inReal).toBeCloseTo(level, 6)
  })

  it('versement négatif : un retrait qui suit les prix, dans les deux monnaies', () => {
    const span = { fromYear: 2026, toYear: 2036, start: from, end: '2036-01-15' }
    const inReal = projectTotals({ today: 300000, monthly: -500, rate: (1.05 / 1.02 - 1) * 100, ...span }).at(-1)
    const nominal = projectTotals({ today: 300000, monthly: -500, rate: 5, indexation: 2, ...span }).at(-1)
    expect(inReal.total).toBeCloseTo(futureValue({ start: 300000, monthly: -500, rate: (1.05 / 1.02 - 1) * 100, months }), 4)
    expect(nominal.total / inReal.total).toBeCloseTo(level, 6)
    expect(inReal).toMatchObject({ contributions: 0, withdrawals: 60000 })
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
