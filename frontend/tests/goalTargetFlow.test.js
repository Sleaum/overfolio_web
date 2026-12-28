import { afterEach, describe, expect, it } from 'vitest'
import { buildChart } from '../src/lib/amounts.js'
import { FLOW_CHARTS } from '../src/lib/charts/index.js'
import { monthsBetween } from '../src/lib/dates.js'
import { planGoal, planGoalOf } from '../src/lib/planGoal.js'
import { priceLevel } from '../src/lib/plan.js'
import { historyCleanTable } from './fixtures/index.js'

afterEach(() => {
  planGoal.value = null
})

describe('« Patrimoine et tendance » lit ton objectif', () => {
  const trend = FLOW_CHARTS.find((spec) => spec.slug === 'wealth-trend')

  it('ton patrimoine prévu au début de la consommation, ajusté de l’inflation, rejoint la ligne d’objectifs de history et termine l’axe', () => {
    planGoal.value = { amount: 650000, iso: '2042-01-01' }
    // Un objectif de history inventé : une date et un montant, sans actif ni instrument
    const table = historyCleanTable()
    table.rows = [...table.rows, { Date: '2035-12-31', 'Assets Master Currency': 500000, EUR: 500000 }]
    const model = buildChart(trend, table)
    const months = monthsBetween(new Date().toISOString().slice(0, 10), '2042-01-01')
    const wanted = Math.round(650000 * priceLevel(2, months))
    expect(model.note).toContain('ton plan')
    const without = (() => {
      const kept = planGoal.value
      planGoal.value = null
      const result = buildChart(trend, table)
      planGoal.value = kept
      return result
    })()
    // Les objectifs eux-mêmes, sans les points intermédiaires de la droite
    const history = (option) => option.series.find((serie) => serie.name === 'Objectifs')?.data.filter((item) => item.symbol !== 'none')
    // Une seule ligne : les objectifs de history, puis celui du plan
    expect(history(without.option)).toEqual([[Date.parse('2035-12-31'), 500000]])
    expect(history(model.option)).toEqual([...history(without.option), { value: [Date.parse('2042-01-01'), wanted], symbol: 'triangle', symbolSize: 13 }])
    // Un point par mois sur les droites : le zoom les garde visibles et cale l'axe des montants sur la période
    const goals = model.option.series.find((serie) => serie.name === 'Objectifs').data
    expect(goals.length).toBeGreaterThan(70)
    expect(model.option.xAxis.max).toBe(Date.parse('2042-01-01'))
    expect(model.option.xAxis.min).toBe(without.option.xAxis.min)
  })

  it('une année choisie : le plan d’une autre année n’étire pas l’axe', () => {
    planGoal.value = { amount: 650000, iso: '2042-01-01' }
    const model = buildChart(trend, { ...historyCleanTable(), year: '2026' })
    expect(model.note).not.toContain('ton plan')
  })

  it('pas d’objectif sans date à toi, ni une fois la phase commencée', () => {
    const plan = { origin: { date: 'mine' }, months: 12, amount: 1000, date: '2042-01-01' }
    expect(planGoalOf(plan)).toEqual({ iso: '2042-01-01', amount: 1000 })
    expect(planGoalOf({ ...plan, origin: { date: 'default' } })).toBeNull()
    expect(planGoalOf({ ...plan, months: 0 })).toBeNull()
    expect(planGoalOf(null)).toBeNull()
  })

  it('sans objectif : les lignes de history seules', () => {
    const model = buildChart(trend, historyCleanTable())
    expect(model.note).not.toContain('ton plan')
  })
})
