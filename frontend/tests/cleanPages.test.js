import { describe, expect, it } from 'vitest'
import { collectDropped } from '../src/lib/aggregate.js'
import { buildChart } from '../src/lib/amounts.js'
import { ENVELOPE_CHARTS } from '../src/lib/charts/index.js'
import { userAllocation } from '../src/lib/models.js'
import { readPortfolio } from '../src/lib/simulation.js'
import { buildSnapshot } from '../src/lib/snapshot.js'
import { buildStrategy } from '../src/lib/strategy.js'
import { currentAmounts } from '../src/lib/target.js'
import { historyCleanTable, portfolioCleanTable } from './fixtures/index.js'

const TODAY = '2026-11-28'

describe('Snapshot, Envelopes et Volatility lisent les lignes propres', () => {
  it('Snapshot : page construite dans les deux modes', () => {
    for (const mode of ['gross', 'net']) {
      const [model] = collectDropped(() => buildSnapshot(portfolioCleanTable(), historyCleanTable(), TODAY, mode))
      expect(model.total, mode).toBeGreaterThan(0)
    }
  })

  it('Envelopes : anneau des enveloppes construit (la fixture n’a pas de colonne Area)', () => {
    const spec = ENVELOPE_CHARTS.find((chart) => chart.table === 'portfolio')
    const model = buildChart(spec, portfolioCleanTable())
    expect(model.empty ?? model.problem).toBeUndefined()
    expect(model.option.series.length).toBeGreaterThan(0)
  })

})

describe('Strategy, Simulation, Models et Target lisent les lignes propres', () => {
  it('construisent leur résultat à partir de portfolio', () => {
    const portfolio = portfolioCleanTable()
    // Sans colonne d'attribut (ni Area, ni Sector…), Strategy dit lesquelles manquent (plus d'anneau « Instruments »)
    expect(() => buildStrategy(portfolio, null, 'all')).toThrow(/localisation/)
    const withArea = { ...portfolio, columns: [...portfolio.columns, 'Area'], rows: portfolio.rows.map((row) => ({ ...row, Area: 'France' })) }
    const model = buildStrategy(withArea, null, 'all')
    expect(model.charts.map((chart) => chart.key)).toEqual(['area'])
    expect(model.map.countries.length).toBeGreaterThan(0)
    expect(readPortfolio(portfolio).assets.length).toBeGreaterThan(0)
    expect(Object.keys(userAllocation(portfolio, 'net')).length).toBeGreaterThan(0)
    expect(Object.keys(currentAmounts(portfolio, 'classes', 'gross').amounts).length).toBeGreaterThan(0)
  })
})
