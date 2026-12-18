import { describe, expect, it } from 'vitest'
import { buildChart } from '../src/lib/amounts.js'
import { FLOW_CHARTS } from '../src/lib/charts/index.js'
import { panelsHeight } from '../src/lib/charts/flowAssets.js'
import { historyCleanTable } from './fixtures/index.js'

const chart = (slug) => FLOW_CHARTS.find((spec) => spec.slug === slug)

describe('Évolution par type d’actif : un petit graphique par type', () => {
  it('un graphique par type détenu, chacun à sa propre échelle, du plus gros au plus petit', () => {
    const model = buildChart(chart('assets-over-time'), historyCleanTable())
    const { grid, yAxis, series, title } = model.option
    expect(grid.length).toBe(series.length)
    expect(yAxis.length).toBe(series.length)
    expect(series.every((serie, i) => serie.xAxisIndex === i && serie.yAxisIndex === i)).toBe(true)
    const last = series.map((serie) => serie.data.at(-1))
    expect(last).toEqual([...last].sort((a, b) => b - a))
    expect(title[0].text).toContain(series[0].name)
    expect(model.height).toBe(panelsHeight(series.length))
  })
})
