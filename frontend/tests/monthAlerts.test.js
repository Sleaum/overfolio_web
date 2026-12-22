import { describe, expect, it } from 'vitest'
import { ALERT_LIMITS, concentrationAlerts, monthAlerts, targetAlerts } from '../src/lib/monthAlerts.js'

const portfolio = (extra = {}) => ({
  columns: ['Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Assets Master Currency', 'Liabilities Master Currency'],
  rows: [
    { Asset: 'real estate', 'Sub Asset': 'Residence', Instrument: 'House', 'Assets Master Currency': 400000 },
    { Asset: 'public equity', 'Sub Asset': 'Stock', Instrument: 'Apple', Envelope: 'CTO', 'Assets Master Currency': 20000 },
    { Asset: 'public equity', 'Sub Asset': 'Stock', Instrument: 'Apple', Envelope: 'PEA', 'Assets Master Currency': 10000 },
    { Asset: 'public equity', 'Sub Asset': 'ETF', Instrument: 'ETF World', Envelope: 'PEA', 'Assets Master Currency': 50000 },
    { Asset: 'fiat', 'Sub Asset': 'Cash', Instrument: 'Livret A', Envelope: 'Livret A', 'Assets Master Currency': 20000 },
  ],
  synced_at: '2026-12-01T10:00:00Z',
  invalid_cells: 0,
  ...extra,
})
const budget = (expenses) => ({
  columns: ['Source', 'Destination', 'Value'],
  rows: [
    { Source: 'Salary', Destination: 'Rent', Value: expenses },
    { Source: 'Salary', Destination: 'Savings', Value: 500 },
  ],
})
const USAGE = ['Residence']
const today = new Date('2026-12-18T12:00:00Z')

describe('targetAlerts', () => {
  it('catégories à plus de 5 points de la cible, sans le patrimoine d’usage', () => {
    const target = { basis: 'types', types: { 'public equity': 60, fiat: 40 } }
    // Financier : 80 000 actions (80 %), 20 000 liquidités (20 %)
    expect(targetAlerts(portfolio(), target, USAGE, 'gross').map((item) => [item.key, Math.round(item.gap)])).toEqual([
      ['public equity', -20],
      ['fiat', 20],
    ])
  })

  it('sans cible complète : rien', () => {
    expect(targetAlerts(portfolio(), { basis: 'types', types: { fiat: 30 } }, USAGE, 'gross')).toEqual([])
    expect(targetAlerts(portfolio(), null, USAGE, 'gross')).toEqual([])
  })
})

describe('concentrationAlerts', () => {
  it('une ligne dans deux enveloppes compte une fois ; ETF et liquidités ne sont pas des concentrations', () => {
    // Apple 30 000 sur 100 000 de patrimoine financier brut
    expect(concentrationAlerts(portfolio(), USAGE)).toEqual([{ name: 'Apple', share: 0.3 }])
  })

  it('la résidence ne compte que si elle n’est pas du patrimoine d’usage', () => {
    expect(concentrationAlerts(portfolio(), USAGE).map((line) => line.name)).not.toContain('House')
    expect(concentrationAlerts(portfolio(), []).map((line) => line.name)).toEqual(['House']) // 400 000 sur 500 000
  })
})

describe('monthAlerts', () => {
  it('rien à signaler', () => {
    const quiet = portfolio({ rows: portfolio().rows.filter((row) => row.Instrument !== 'Apple') })
    expect(monthAlerts({ tables: { portfolio: quiet, budget: budget(2000) }, usage: USAGE, mode: 'gross', today })).toEqual([])
  })

  it('liquidités sous 3 mois, synchronisation ancienne, cellules illisibles', () => {
    const alerts = monthAlerts({
      tables: { portfolio: portfolio({ synced_at: '2026-10-01T10:00:00Z', invalid_cells: 2 }), budget: budget(9500), inout: { invalid_cells: 1 } },
      usage: USAGE,
      mode: 'gross',
      today,
    })
    expect(alerts.map((alert) => alert.key)).toEqual(['cash', 'line', 'sync', 'invalid'])
    expect(alerts[0].months).toBeCloseTo(20000 / 9500)
    expect(alerts[2].days).toBe(78)
    expect(alerts[3].tables).toEqual([
      { table: 'portfolio', count: 2 },
      { table: 'inout', count: 1 },
    ])
  })

  it('dette écrite en positif : signalée avec son nom', () => {
    const rows = [...portfolio().rows, { Asset: 'real estate', Instrument: 'Loan', 'Liabilities Master Currency': 90000 }]
    const alerts = monthAlerts({ tables: { portfolio: portfolio({ rows }) }, usage: USAGE, mode: 'gross', today })
    expect(alerts.find((alert) => alert.key === 'debt')).toEqual({ key: 'debt', names: ['Loan'] })
    rows[rows.length - 1]['Liabilities Master Currency'] = -90000
    expect(monthAlerts({ tables: { portfolio: portfolio({ rows }) }, usage: USAGE, mode: 'gross', today }).map((alert) => alert.key)).not.toContain('debt')
  })

  it('seuils', () => {
    expect(ALERT_LIMITS).toEqual({ gapPoints: 5, months: 3, syncDays: 35, line: 0.2 })
  })
})
