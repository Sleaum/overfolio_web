import { afterEach, describe, expect, it } from 'vitest'
import { buildChart } from '../src/lib/amounts.js'
import { FLOW_CHARTS } from '../src/lib/charts/index.js'
import { profileGoal } from '../src/lib/goal.js'
import { modelTarget, targetView, yearToDate } from '../src/lib/modelTarget.js'
import { historyCleanTable } from './fixtures/index.js'

afterEach(() => {
  profileGoal.value = {}
  modelTarget.value = { ...modelTarget.value, year: 2040, monthly: null, rate: null }
})

describe('Target lit ton objectif', () => {
  it('année, versement et rendement de ton objectif, sinon ceux de la cible', () => {
    modelTarget.value = { ...modelTarget.value, year: 2040, monthly: 500, rate: 4 }
    expect(targetView.value).toMatchObject({ year: 2040, monthly: 500, rate: 4 })
    profileGoal.value = { date: '2042-06-30', monthly: 900, currency: 'EUR' }
    expect(targetView.value).toMatchObject({ year: 2042, monthly: 900, rate: 4 })
  })

  it('une année devient une date d’objectif, au même jour que celle gardée', () => {
    expect(yearToDate(2045, '2042-06-30')).toBe('2045-06-30')
    expect(yearToDate(2045, undefined)).toBe('2045-12-31')
  })
})

describe('« Patrimoine et tendance » lit ton objectif', () => {
  const trend = FLOW_CHARTS.find((spec) => spec.slug === 'wealth-trend')

  it('ton objectif remplace les lignes d’objectif de history', () => {
    profileGoal.value = { amount: 650000, date: '2042-06-30', currency: 'EUR' }
    const model = buildChart(trend, historyCleanTable())
    const goals = model.option.series.find((serie) => serie.data?.length === 1 && serie.data[0][1] === 650000)
    expect(goals).toBeTruthy()
    expect(model.note).toContain('le tien')
  })

  it('sans objectif : les lignes de history, en secours', () => {
    const model = buildChart(trend, historyCleanTable())
    expect(model.note).not.toContain('le tien')
  })
})
