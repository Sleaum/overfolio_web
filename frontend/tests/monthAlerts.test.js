// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import MonthAlerts from '../src/components/MonthAlerts.vue'
import { i18n } from '../src/i18n/index.js'
import { alertsSeen, forgetSeenAlerts, isAlertSeen, markAlertSeen } from '../src/lib/alertsSeen.js'
import { ALERT_LIMITS, monthAlerts, monthDriver, staleTables, widerGaps } from '../src/lib/monthAlerts.js'
import { readPreference } from '../src/lib/preferences.js'

const COLUMNS = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Quantity', 'Assets Master Currency', 'Liabilities Master Currency']
const line = (Asset, sub, Instrument, Quantity, value) => ({ Asset, 'Sub Asset': sub, Instrument, Envelope: 'CTO', Quantity, 'Assets Master Currency': value })
const HOLDINGS = [
  line('real estate', 'Residence', 'House', 1, 400000),
  line('public equity', 'Stock', 'Alpha', 100, 30000),
  line('public equity', 'ETF', 'ETF World', 500, 50000),
  line('fiat', 'Cash', 'Livret', null, 20000),
]
const on = (Date, rows) => rows.map((row) => ({ ...row, Date }))
const portfolio = (extra = {}) => ({ columns: COLUMNS, rows: on('2026-12-18', HOLDINGS), synced_at: '2026-12-18T10:00:00Z', invalid_cells: 0, ...extra })
const history = (rows = HOLDINGS, extra = {}) => ({ columns: COLUMNS, rows: on('2026-11-30', rows), synced_at: '2026-12-18T10:00:00Z', invalid_cells: 0, ...extra })
const inout = (rows = []) => ({ columns: ['Date', 'In', 'Out'], rows, synced_at: '2026-12-18T10:00:00Z' })
const budget = (expenses) => ({
  columns: ['Source', 'Destination', 'Value'],
  rows: [
    { Source: 'Salary', Destination: 'Rent', Value: expenses },
    { Source: 'Salary', Destination: 'Savings', Value: 500 },
  ],
})
const usage = ['Residence']
const today = new Date('2026-12-18T12:00:00Z')
const run = (tables, options = {}) => monthAlerts({ tables, usage, today, ...options })
const keys = (tables, options) => run(tables, options).alerts.map((alert) => alert.key)

afterEach(forgetSeenAlerts)

describe('monthAlerts', () => {
  it('rien à signaler : ni concentration ni écart à la cible stable, plus vérifiés', () => {
    const target = { basis: 'types', types: { 'public equity': 40, fiat: 60 } }
    const result = run({ portfolio: portfolio(), history: history(), inout: inout(), budget: budget(2000) }, { target })
    expect(result).toEqual({ alerts: [], asOf: '2026-12-18', since: '2026-11-30' })
  })

  it('range les alertes par en-tête : fix, warn, info', () => {
    const now = [HOLDINGS[0], line('public equity', 'Stock', 'Alpha', 100, 26000), HOLDINGS[2], HOLDINGS[3]]
    const { alerts } = run({ portfolio: portfolio({ rows: on('2026-12-18', now), invalid_cells: 2 }), history: history(), inout: inout(), budget: budget(9500) })
    expect(alerts.map((alert) => `${alert.tag}:${alert.key}`)).toEqual(['fix:invalid', 'warn:cash', 'info:month'])
    expect(alerts[1].months).toBeCloseTo(20000 / 9500)
    expect(alerts[2].driver).toMatchObject({ label: 'Stock', gain: -4000, total: -4000 })
  })

  it('ligne oubliée dans portfolio', () => {
    const rows = on('2026-12-18', HOLDINGS.filter((row) => row.Instrument !== 'Alpha'))
    const [alert] = run({ portfolio: portfolio({ rows }), history: history(), inout: inout() }).alerts
    expect(alert).toMatchObject({ key: 'suspect', tag: 'fix', line: { name: 'Alpha', kind: 'gone', amount: -30000 } })
  })

  it('dette écrite en positif : signalée avec son nom', () => {
    const rows = on('2026-12-18', [...HOLDINGS, { Asset: 'real estate', Instrument: 'Loan', 'Liabilities Master Currency': 90000 }])
    expect(run({ portfolio: portfolio({ rows }) }).alerts.find((alert) => alert.key === 'debt').names).toEqual(['Loan'])
  })

  it('positions anciennes, même synchronisées aujourd’hui', () => {
    const [alert] = run({ portfolio: portfolio({ rows: on('2026-10-20', HOLDINGS) }) }).alerts
    expect(alert).toMatchObject({ key: 'positions', days: 59, date: '2026-10-20' })
    expect(keys({ portfolio: portfolio({ rows: on('2026-11-20', HOLDINGS) }) })).toEqual([])
  })

  it('history en retard de plus de deux mois : pas de comparaison', () => {
    const old = { ...history(), rows: on('2026-08-31', HOLDINGS.slice(0, 1)) }
    expect(run({ portfolio: portfolio(), history: old, inout: inout() })).toMatchObject({ alerts: [], since: '' })
  })

  it('seuils', () => {
    expect(ALERT_LIMITS).toMatchObject({ months: 3, syncDays: 35, lagDays: 7, gapPoints: 5, gapWider: 1, share: 0.5, minimum: 0.005 })
  })
})

describe('staleTables', () => {
  const at = (day) => ({ synced_at: `2026-12-${day}T10:00:00Z` })
  it('tous les onglets, pas seulement portfolio : trop vieux, ou en retard sur les autres', () => {
    expect(staleTables({ portfolio: at(18), history: at(18), inout: at('05'), budget: null }, today)).toEqual([{ name: 'inout', days: 13 }])
    expect(staleTables({ portfolio: at(12), history: at(18) }, today)).toEqual([])
    expect(staleTables({ portfolio: { synced_at: '2026-10-01T10:00:00Z' } }, today)).toEqual([{ name: 'portfolio', days: 78 }])
    expect(staleTables({ portfolio: { synced_at: null } }, today)).toEqual([])
  })
})

describe('widerGaps', () => {
  const target = { basis: 'types', types: { crypto: 10, fiat: 90 } }
  const pair = (asset, before, after, flow) => ({ asset, subAsset: '', before, after, flow, gain: after - before - flow })
  it('un écart qui se creuse, à cause des prix ou des achats', () => {
    const byPrices = widerGaps([pair('crypto', 12000, 24000, 0), pair('fiat', 88000, 88000, 0)], target)
    expect(byPrices).toHaveLength(2)
    expect(byPrices[0]).toMatchObject({ key: 'crypto', cause: 'price' })
    expect(byPrices[0].before).toBeCloseTo(2)
    expect(byPrices[0].now).toBeCloseTo((24 / 112) * 100 - 10)
    expect(widerGaps([pair('crypto', 12000, 24000, 12000), pair('fiat', 88000, 76000, -12000)], target)[0].cause).toBe('flow')
  })

  it('écart grand mais stable, ou cible incomplète : rien', () => {
    expect(widerGaps([pair('crypto', 30000, 30200, 0), pair('fiat', 70000, 70000, 0)], target)).toEqual([])
    expect(widerGaps([pair('crypto', 12000, 24000, 0)], { basis: 'types', types: { crypto: 10 } })).toEqual([])
    expect(widerGaps([pair('crypto', 12000, 24000, 0)], null)).toEqual([])
  })
})

describe('monthDriver', () => {
  const gains = (...list) => list.map(([subAsset, gain]) => ({ asset: '', subAsset, instrument: subAsset, gain }))
  it('le sous-type qui explique la moitié au moins, dans le sens du mois', () => {
    expect(monthDriver(gains(['Stock', -700], ['Gold', -400], ['Bond', 100]))).toMatchObject({ label: 'Stock', gain: -700, total: -1000 })
    expect(monthDriver(gains(['Stock', 400], ['Gold', 350], ['Bond', 250]))).toBeNull()
    expect(monthDriver(gains(['Stock', 700], ['Gold', 300]), 2000)).toBeNull()
  })
})

describe('alertsSeen', () => {
  it('vue : masquée ce mois-ci, de retour si elle s’aggrave ou le mois suivant', () => {
    markAlertSeen({ id: 'move:stock', size: 0.1 }, '2026-12')
    expect(isAlertSeen({ id: 'move:stock', size: 0.12 }, '2026-12')).toBe(true)
    expect(isAlertSeen({ id: 'move:stock', size: 0.13 }, '2026-12')).toBe(false)
    expect(isAlertSeen({ id: 'move:stock', size: 0.1 }, '2027-01')).toBe(false)
    markAlertSeen({ id: 'cash', size: 1 }, '2027-01')
    expect(Object.keys(alertsSeen.value)).toEqual(['cash']) // les mois passés sont oubliés
    expect(JSON.parse(readPreference('alertsSeen'))).toEqual({ cash: { month: '2027-01', size: 1 } })
  })
})

describe('MonthAlerts.vue', () => {
  const render = (tables) => mount(MonthAlerts, { props: { tables }, global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  it('en-tête comme dans un commit git, puis « Vu » la masque', async () => {
    const wrapper = render({ portfolio: portfolio({ rows: on('2026-12-18', []), invalid_cells: 3 }) })
    const item = wrapper.get('[data-testid="alert-invalid"]')
    expect(item.get('code').text()).toBe('fix:')
    expect(item.text()).toContain('portfolio (3)')
    await item.get('button').trigger('click')
    expect(wrapper.find('[data-testid="alert-invalid"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="month-alerts-none"]').text()).toBe('Rien de nouveau à signaler.')
    await wrapper.get('[data-testid="month-alerts-forget"]').trigger('click')
    expect(wrapper.find('[data-testid="alert-invalid"]').exists()).toBe(true)
  })
})
