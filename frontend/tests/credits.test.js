import { describe, expect, it } from 'vitest'
import { buildChart, setAmountMode } from '../src/lib/amounts.js'
import { FLOW_CHARTS } from '../src/lib/charts/index.js'
import { lastBalances } from '../src/lib/charts/flowDebts.js'

const spec = FLOW_CHARTS.find((chart) => chart.slug === 'debts-by-asset')
const history = {
  columns: ['Date', 'Asset', 'Instrument', 'Assets Master Currency', 'Liabilities Master Currency'],
  rows: [
    { Date: '2026-10-31', Asset: 'real estate', Instrument: 'House', 'Assets Master Currency': 300000 },
    { Date: '2026-10-31', Asset: 'real estate', Instrument: 'Mortgage', 'Liabilities Master Currency': -151000 },
    { Date: '2026-10-31', Asset: 'depreciating', Instrument: 'Car loan', 'Liabilities Master Currency': -9000 },
    { Date: '2026-11-30', Asset: 'real estate', Instrument: 'House', 'Assets Master Currency': 300000 },
    { Date: '2026-11-30', Asset: 'real estate', Instrument: 'Mortgage', 'Liabilities Master Currency': -150000 },
    { Date: '2026-11-30', Asset: 'depreciating', Instrument: 'Car loan', 'Liabilities Master Currency': -8500 },
  ],
}

describe('Tes crédits (Flow)', () => {
  it('affiché en brut comme en net', () => {
    expect(spec.hidden).toBeUndefined()
    for (const mode of ['gross', 'net']) {
      setAmountMode(mode)
      const model = buildChart(spec, history)
      expect(model.empty ?? model.problem, mode).toBeUndefined()
    }
  })

  it('un petit graphique par prêt, et le capital restant dû au dernier mois', () => {
    const model = buildChart(spec, history)
    expect(model.option.series.map((serie) => serie.name)).toEqual(['Mortgage', 'Car loan'])
    expect(model.bars.items).toEqual([
      { name: 'Mortgage', value: 150000, share: 150000 / 158500 },
      { name: 'Car loan', value: 8500, share: 8500 / 158500 },
    ])
  })

  it('sans crédit : message', () => {
    const none = { ...history, rows: history.rows.filter((row) => row.Instrument === 'House') }
    expect(buildChart(spec, none).empty).toBeTruthy()
  })

  it('lastBalances : vide sans mois', () => {
    expect(lastBalances({ months: [], series: [], values: [], totals: [] })).toEqual([])
  })
})
