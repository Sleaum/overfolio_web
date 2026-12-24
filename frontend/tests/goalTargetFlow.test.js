import { afterEach, describe, expect, it } from 'vitest'
import { buildChart } from '../src/lib/amounts.js'
import { FLOW_CHARTS } from '../src/lib/charts/index.js'
import { monthsBetween } from '../src/lib/dates.js'
import { profileGoal } from '../src/lib/goal.js'
import { priceLevel } from '../src/lib/plan.js'
import { historyCleanTable } from './fixtures/index.js'

afterEach(() => {
  profileGoal.value = {}
})

describe('« Patrimoine et tendance » lit ton objectif', () => {
  const trend = FLOW_CHARTS.find((spec) => spec.slug === 'wealth-trend')

  it('le montant visé de ton plan, ajusté de l’inflation, s’ajoute aux lignes de history et termine l’axe', () => {
    profileGoal.value = { amount: 650000, date: '2042-06-30', currency: 'EUR' }
    const model = buildChart(trend, historyCleanTable())
    const months = monthsBetween(new Date().toISOString().slice(0, 10), '2042-06-30')
    const wanted = Math.round(650000 * priceLevel(2, months))
    const goals = model.option.series.find((serie) => serie.data?.length === 1 && serie.data[0][1] === wanted)
    expect(goals).toBeTruthy()
    expect(model.note).toContain('ton plan')
    const without = (() => {
      const kept = profileGoal.value
      profileGoal.value = {}
      const result = buildChart(trend, historyCleanTable())
      profileGoal.value = kept
      return result
    })()
    const history = (option) => option.series.find((serie) => serie.name === 'Objectifs')?.data
    expect(history(model.option)).toEqual(history(without.option))
    expect(model.option.xAxis.max).toBe(Date.parse('2042-06-30'))
    expect(model.option.xAxis.min).toBe(without.option.xAxis.min)
  })

  it('une année choisie : le plan d’une autre année n’étire pas l’axe', () => {
    profileGoal.value = { amount: 650000, date: '2042-06-30', currency: 'EUR' }
    const model = buildChart(trend, { ...historyCleanTable(), year: '2026' })
    expect(model.note).not.toContain('ton plan')
  })

  it('sans objectif : les lignes de history seules', () => {
    const model = buildChart(trend, historyCleanTable())
    expect(model.note).not.toContain('ton plan')
  })
})
