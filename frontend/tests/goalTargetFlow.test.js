import { afterEach, describe, expect, it } from 'vitest'
import { buildChart } from '../src/lib/amounts.js'
import { FLOW_CHARTS } from '../src/lib/charts/index.js'
import { monthsBetween } from '../src/lib/dates.js'
import { profileGoal } from '../src/lib/goal.js'
import { modelTarget, targetView } from '../src/lib/modelTarget.js'
import { priceLevel } from '../src/lib/plan.js'
import { historyCleanTable } from './fixtures/index.js'

afterEach(() => {
  profileGoal.value = {}
  modelTarget.value = { ...modelTarget.value, year: 2040, monthly: null, rate: null }
})

describe('Target lit ton objectif', () => {
  it('l’année de ton plan, sinon celle gardée autrefois dans la cible', () => {
    modelTarget.value = { ...modelTarget.value, year: 2041 }
    expect(targetView.value.year).toBe(2041)
    profileGoal.value = { date: '2042-06-30' }
    expect(targetView.value.year).toBe(2042)
  })
})

describe('« Patrimoine et tendance » lit ton objectif', () => {
  const trend = FLOW_CHARTS.find((spec) => spec.slug === 'wealth-trend')

  it('le montant visé de ton plan, ajusté de l’inflation, remplace les lignes d’objectif de history', () => {
    profileGoal.value = { amount: 650000, date: '2042-06-30', currency: 'EUR' }
    const model = buildChart(trend, historyCleanTable())
    const months = monthsBetween(new Date().toISOString().slice(0, 10), '2042-06-30')
    const wanted = Math.round(650000 * priceLevel(2, months))
    const goals = model.option.series.find((serie) => serie.data?.length === 1 && serie.data[0][1] === wanted)
    expect(goals).toBeTruthy()
    expect(model.note).toContain('ton plan')
  })

  it('sans objectif : les lignes de history, en secours', () => {
    const model = buildChart(trend, historyCleanTable())
    expect(model.note).not.toContain('ton plan')
  })
})
