// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import MonthReviewAlerts from '../src/components/MonthReviewAlerts.vue'
import { i18n } from '../src/i18n/index.js'
import { alertsSeen, forgetSeenAlerts, isAlertSeen, markAlertSeen } from '../src/lib/alertsSeen.js'
import { ALERT_LIMITS, monthAlerts, monthDriver } from '../src/lib/monthAlerts.js'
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
const usage = ['Residence']
const run = (tables) => monthAlerts({ tables, usage })

afterEach(forgetSeenAlerts)

describe('monthAlerts', () => {
  it('rien à signaler', () => {
    const result = run({ portfolio: portfolio(), history: history(), inout: inout() })
    expect(result).toEqual({ alerts: [], asOf: '2026-12-18', since: '2026-11-30' })
  })

  it('range les alertes par en-tête, sans ce qui ne date pas du mois', () => {
    const now = [HOLDINGS[0], line('public equity', 'Stock', 'Alpha', 100, 26000), HOLDINGS[2], HOLDINGS[3]]
    const { alerts } = run({ portfolio: portfolio({ rows: on('2026-12-18', now), invalid_cells: 2 }), history: history(), inout: inout() })
    expect(alerts.map((alert) => `${alert.tag}:${alert.key}`)).toEqual(['info:month'])
    expect(alerts[0].driver).toMatchObject({ label: 'Stock', gain: -4000, total: -4000 })
  })

  it('ligne oubliée dans portfolio', () => {
    const rows = on('2026-12-18', HOLDINGS.filter((row) => row.Instrument !== 'Alpha'))
    const [alert] = run({ portfolio: portfolio({ rows }), history: history(), inout: inout() }).alerts
    expect(alert).toMatchObject({ key: 'suspect', tag: 'fix', line: { name: 'Alpha', kind: 'gone', amount: -30000 } })
  })

  it('history en retard de plus de deux mois : pas de comparaison', () => {
    const old = { ...history(), rows: on('2026-08-31', HOLDINGS.slice(0, 1)) }
    expect(run({ portfolio: portfolio(), history: old, inout: inout() })).toMatchObject({ alerts: [], since: '' })
  })

  it('seuils', () => {
    expect(ALERT_LIMITS).toMatchObject({ share: 0.5, recordDays: 62, minimum: 0.005 })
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

describe('MonthReviewAlerts.vue : les alertes de tes positions', () => {
  // Un bilan sans rien à signaler par lui-même : seules les alertes de tes positions s'affichent
  const review = { key: '1900-01' }
  const render = (props) => mount(MonthReviewAlerts, { props: { review, today: '2026-12-18', current: true, ...props }, global: { plugins: [i18n], stubs: { RouterLink: { template: '<a><slot /></a>' } } } })
  it('en-tête comme dans un commit git, puis « Vu » la masque', async () => {
    const rows = on('2026-12-18', HOLDINGS.filter((row) => row.Instrument !== 'Alpha'))
    const wrapper = render({ portfolio: portfolio({ rows }), history: history(), inout: inout() })
    const item = wrapper.get('[data-testid="review-alert-suspect"]')
    expect(item.get('code').text()).toBe('fix:')
    expect(item.text()).toContain('Alpha')
    await item.get('button').trigger('click')
    expect(wrapper.find('[data-testid="review-alert-suspect"]').exists()).toBe(false)
    await wrapper.get('[data-testid="month-alerts-forget"]').trigger('click')
    expect(wrapper.find('[data-testid="review-alert-suspect"]').exists()).toBe(true)
  })
})
