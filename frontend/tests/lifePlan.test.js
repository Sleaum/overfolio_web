import { describe, expect, it } from 'vitest'
import { badMarketParams, exhaustion, lifeDates, lifePhases, needTable, pensionAt, retirement, sustainableSpending } from '../src/lib/lifePlan.js'
import { resolvePlan } from '../src/lib/plan.js'
import { assetMix } from '../src/lib/planSheet.js'
import { simulate } from '../src/lib/simulation.js'
import { projectTotals } from '../src/lib/target.js'

const span = { fromYear: 2026, toYear: 2036 }
const last = (path) => path[path.length - 1]

describe('ton plan sur toute la vie', () => {
  it('commence les retraits à la retraite, et les versements s’arrêtent la veille', () => {
    expect(lifeDates({ retirementYear: 2054, birthYear: 1990, defaultStart: 2041, thisYear: 2026 })).toEqual({ monthlyEnd: 2053, withdrawalStart: 2054, consumption: 2054, lastAge: 95, lastYear: 2085 })
    expect(lifeDates({ target: { withdrawalStart: 2030, monthlyEnd: 2028, lastAge: 80 }, defaultStart: 2041, thisYear: 2026 })).toMatchObject({ monthlyEnd: 2028, withdrawalStart: 2030, consumption: 2030, lastYear: 2060 })
    expect(retirement({ birthYear: 1990, pensionAge: 66, pensions: { 66: 1500 }, pension: 900 })).toEqual({ age: 66, year: 2056, monthly: 1500 })
    expect(pensionAt({ pension: 900 }, 62)).toBe(900)
    expect(retirement({})).toEqual({ age: 64, year: null, monthly: 0 })
    expect(lifePhases({ thisYear: 2026, monthlyEnd: 2030, withdrawalStart: 2033, retirementYear: 2035, lastYear: 2040 }).map((p) => [p.key, p.from, p.to])).toEqual([
      ['saving', 2026, 2030],
      ['pause', 2031, 2032],
      ['capital', 2033, 2034],
      ['retirement', 2035, 2040],
    ])
  })

  it('retire le besoin moins la pension, pris sur chaque actif selon son poids', () => {
    const mix = [{ weight: 0.5, share: 1, rate: 0 }, { weight: 0.5, share: 0, rate: 10 }]
    const path = projectTotals({ today: 1000, mix, monthly: 0, withdrawal: 120, withdrawalStart: 2028, withdrawalGrowth: 0, pension: 48, pensionStart: 2030, ...span, toYear: 2031 })
    const row = (year) => path.find((point) => point.year === year)
    expect(row(2028)).toMatchObject({ need: 120, pension: 0, withdrawal: 120 })
    expect(row(2030).withdrawal).toBeCloseTo(72)
    expect(row(2030).pension).toBeCloseTo(48)
    // total = aujourd'hui + versements − retraits + intérêts
    expect(last(path).total).toBeCloseTo(1000 - last(path).withdrawals + last(path).interest)
  })

  it('un seul actif au rendement du plan donne le même chiffre qu’avant', () => {
    const args = { today: 1000, monthly: 100, rate: 6, ...span }
    expect(last(projectTotals({ ...args, mix: [{ weight: 1, share: 1, rate: 6 }] })).total).toBeCloseTo(last(projectTotals(args)).total)
  })

  it('dit quand l’argent manque et la dépense qui tient jusqu’au bout', () => {
    const run = (need) => projectTotals({ today: 10000, rate: 0, withdrawal: need, withdrawalStart: 2027, withdrawalGrowth: 0, indexed: true, ...span })
    expect(exhaustion(run(4000))).toBe(2029)
    // Dix années de retraits sur 10 000, sans rendement
    expect(sustainableSpending(run)).toBe(1000)
    expect(exhaustion(run(1000))).toBeNull()
  })

  it('en monnaie courante, le besoin suit les prix : la même chose qu’en monnaie d’aujourd’hui', () => {
    const args = { today: 100000, withdrawal: 6000, withdrawalStart: 2027, withdrawalGrowth: 0, indexed: true, monthly: 100, ...span }
    const real = last(projectTotals({ ...args, rate: (1.06 / 1.02 - 1) * 100 }))
    const nominal = last(projectTotals({ ...args, rate: 6, indexation: 2 }))
    expect(nominal.total / 1.02 ** 10).toBeCloseTo(real.total, 0)
  })

  it('la pension est versée dès la retraite ; dès les retraits, le capital la complète jusqu’aux dépenses', () => {
    const path = projectTotals({ today: 1000, monthly: 0, withdrawal: 120, withdrawalStart: 2030, withdrawalGrowth: 0, pension: 48, pensionStart: 2028, ...span, toYear: 2031 })
    const row = (year) => path.find((point) => point.year === year)
    expect(row(2027).paid).toBe(0)
    expect(row(2028).paid).toBeCloseTo(48)
    expect(row(2028)).toMatchObject({ need: 0, withdrawal: 0, total: 1000 })
    expect(row(2030).paid).toBeCloseTo(48)
    expect(row(2030).withdrawal).toBeCloseTo(72)
    // Pension au-dessus des dépenses : versée en entier, rien n'est pris ni placé
    const rich = projectTotals({ today: 1000, monthly: 0, withdrawal: 120, withdrawalStart: 2028, withdrawalGrowth: 0, pension: 240, pensionStart: 2028, ...span, toYear: 2028 }).at(-1)
    expect(rich.paid).toBeCloseTo(240)
    expect(rich).toMatchObject({ withdrawal: 0, total: 1000 })
    const rows = needTable({ need: 120, pensionYearly: 48, withdrawalStart: 2030, retirementYear: 2028, lastYear: 2050, thisYear: 2026, inflation: 0 })
    expect(rows).toEqual([{ year: 2028, need: 0, pension: 48, taken: 0 }, { year: 2030, need: 120, pension: 48, taken: 72 }, { year: 2040, need: 120, pension: 48, taken: 72 }])
  })

  it('le tableau du besoin est en monnaie courante', () => {
    const rows = needTable({ need: 1000, pensionYearly: 400, withdrawalStart: 2027, retirementYear: 2030, lastYear: 2050, thisYear: 2026, inflation: 10 })
    expect(rows.map((row) => row.year)).toEqual([2027, 2030, 2040])
    expect(rows[0]).toMatchObject({ pension: 0 })
    expect(rows[0].need).toBeCloseTo(1100)
    expect(rows[1].taken).toBeCloseTo(600 * 1.1 ** 4)
  })

  it('les parts des versements : les tiennes en proportion, sinon la cible complète, sinon comme aujourd’hui', () => {
    const rows = [{ key: 'a', label: 'a', amount: 900, net: 5 }, { key: 'b', label: 'b', amount: 100, net: 1 }, { key: 'c', label: 'c', amount: 0, net: 3 }]
    expect(assetMix(rows).mix.map((m) => [m.key, m.share])).toEqual([['a', 0.9], ['b', 0.1]])
    expect(assetMix(rows, { a: 50, c: 50 }).mixBasis).toBe('target')
    expect(assetMix(rows, { a: 50 }).mixBasis).toBe('today')
    const mine = assetMix(rows, { a: 100 }, { b: 30, c: 30 })
    expect(mine.mixBasis).toBe('mine')
    expect(mine.mix.map((m) => m.share)).toEqual([0, 0.5, 0.5])
    expect(assetMix([]).mix).toBeNull()
  })

  it('l’objectif se calcule avec tes actifs', () => {
    const sheet = { start: 1000, average: 100, rate: 5, mix: [{ weight: 1, share: 0, rate: 0 }, { weight: 0, share: 1, rate: 0 }] }
    const plan = resolvePlan({ goal: { inflation: 0 }, sheet, from: '2025-12-31', life: { target: { withdrawalStart: 2028 } } })
    expect(plan.amount).toBe(1000 + 24 * 100)
  })

  it('les marchés mauvais suivent les mêmes mois que le scénario central', () => {
    const flows = { monthly: 100, monthlyEnd: 2027, withdrawal: 1200, withdrawalStart: 2028, withdrawalGrowth: 0, indexed: true }
    const mix = [{ key: 'fiat', weight: 1, share: 1, rate: 2 }]
    const params = badMarketParams({ mix, start: 5000, flows, span: { fromYear: 2026, toYear: 2029 }, inflation: 0, risks: { fiat: { sigma: 0 } } })
    expect(params.schedule.slice(0, 2)).toEqual([100, 100])
    expect(last(params.schedule)).toBe(-100)
    const result = simulate({ ...params, runs: 10 })
    const central = projectTotals({ today: 5000, mix, ...flows, fromYear: 2026, toYear: 2029 })
    expect(result.years).toHaveLength(central.length - 1)
    expect(last(result.years).nominal[0]).toBeCloseTo(last(central).total, 0)
    expect(badMarketParams({ mix: null, start: 5000, flows, span, inflation: 0 })).toBeNull()
  })
})
