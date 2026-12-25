// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import MonthReviewAlerts from '../src/components/MonthReviewAlerts.vue'
import { i18n } from '../src/i18n/index.js'
import { monthReview } from '../src/lib/monthReview.js'
import { monthTrail, reviewAlerts, roundBelow } from '../src/lib/monthReviewAlerts.js'

const TODAY = '2027-06-15'
const COLS = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Ticker', 'Envelope', 'Quantity', 'Assets Master Currency']
const MONTHS = Array.from({ length: 16 }, (_, i) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`)
const LAST = MONTHS[15] // 2026-04

/**
 * Seize relevés inventés : un ETF (100 parts), une action (10 parts) et un livret, prix qui montent et baissent un peu
 * (+1 %, −0,5 %…, plus fort en octobre et novembre 2025). `etf` et `stock` : prix imposés à certains mois ({ 15: 90 }) ; `cash` : montants du livret.
 */
function history({ etf = {}, stock = {}, cash = {}, skip = [] } = {}) {
  const price = (start, forced) => {
    let value = start
    return MONTHS.map((_, i) => {
      if (i) value *= { 9: 1.02, 10: 0.985 }[i] ?? (i % 2 ? 1.01 : 0.995)
      if (forced[i] !== undefined) value = forced[i]
      return value
    })
  }
  const [a, b] = [price(100, etf), price(200, stock)]
  const rows = MONTHS.flatMap((month, i) =>
    skip.includes(i)
      ? []
      : [
          [`${month}-28`, 'public equity', 'ETF', 'Fonds monde', 'XPAR:MOND', 'PEA', 100, 100 * a[i]],
          [`${month}-28`, 'public equity', 'Stock', 'Société A', 'XPAR:SOCA', 'CTO', 10, 10 * b[i]],
          [`${month}-28`, 'fiat', 'Cash', 'Livret', 'EUR', '', null, cash[i] ?? 1000],
        ],
  )
  return { name: 'history', columns: COLS, rows: rows.map((row) => Object.fromEntries(COLS.map((column, i) => [column, row[i]]))) }
}
/** Un versement de 1 € le 10 de chaque mois, sauf ceux de `skip` : assez pour être noté, trop peu pour changer le gain. */
const inout = (skip = []) => ({
  name: 'inout',
  columns: ['Date', 'In', 'Out'],
  rows: MONTHS.filter((month) => !skip.includes(month)).map((month) => ({ Date: `${month}-10`, In: 1, Out: 0 })),
})
const alertsOf = (table, flows = inout(), key = LAST, today = TODAY) => reviewAlerts(monthReview(table, flows, key, [], today), table, flows, today)
const keys = (...args) => alertsOf(...args).map((alert) => `${alert.tag}:${alert.key}`)

describe('un mois ordinaire', () => {
  it('ne signale rien', () => {
    expect(keys(history())).toEqual([])
    expect(reviewAlerts(null, history(), null)).toEqual([])
  })
  it('lit chaque mois une seule fois, d’un relevé à l’autre', () => {
    const table = history()
    expect(monthTrail(table)).toHaveLength(15)
    expect(monthTrail(table)).toBe(monthTrail(table))
  })
})

describe('fix: à corriger', () => {
  it('des relevés manquent avant ce mois', () => {
    const [alert] = alertsOf(history({ skip: [13, 14] }))
    expect(alert).toMatchObject({ key: 'gap', tag: 'fix', count: 3 })
  })

  it('une ligne change sans explication', () => {
    const found = alertsOf(history({ cash: { 15: 4000 } }))
    expect(found[0]).toMatchObject({ key: 'suspect', tag: 'fix', line: { name: 'Livret', kind: 'jump' } })
    // Performance de tout le net faussée par cette ligne : pas de « meilleur mois »
    expect(found.map((alert) => alert.key)).not.toContain('best')
  })

  it('aucun versement, alors qu’il y en a presque tous les mois ; pas pour le mois en cours ni pour qui verse rarement', () => {
    expect(keys(history(), inout([LAST]))).toEqual(['fix:contribution'])
    expect(keys(history(), inout([LAST]), LAST, '2026-04-29')).toEqual([])
    expect(keys(history(), inout([LAST, '2026-03']))).toEqual(['fix:contribution'])
    expect(keys(history(), inout([LAST, '2026-03', '2026-01']))).toEqual([])
    expect(keys(history(), null)).toEqual([])
  })

  it('un ticker au même prix exactement, sauf si son prix ne bouge presque jamais', () => {
    const table = history()
    const [before, now] = table.rows.filter((row) => row.Instrument === 'Société A').slice(-2)
    now['Assets Master Currency'] = before['Assets Master Currency']
    expect(alertsOf(table)).toMatchObject([{ key: 'frozen', names: ['Société A'] }])
    const still = history({ stock: Object.fromEntries(MONTHS.map((_, i) => [i, 200])) })
    expect(keys(still)).toEqual([])
  })
})

describe('warn: à regarder', () => {
  it('un sous-type bouge deux fois plus que d’habitude', () => {
    const alert = alertsOf(history({ etf: { 15: 108 } })).find((item) => item.key === 'move')
    expect(alert).toMatchObject({ tag: 'warn', move: { label: 'ETF' } })
    expect(alert.move.ratio).toBeGreaterThan(2)
  })

  it('un ticker passe 20 % sous son plus haut : signalé une fois, pas les mois d’après', () => {
    const table = history({ stock: { 11: 210, 12: 185, 13: 165, 14: 160, 15: 164 } })
    const drops = (key) => alertsOf(table, inout(), key).filter((alert) => alert.key === 'drop')
    expect(drops(MONTHS[12])).toEqual([])
    expect(drops(MONTHS[13])).toMatchObject([{ drop: { label: 'Société A', high: '2025-12-28' } }])
    expect(drops(MONTHS[13])[0].drop.change).toBeCloseTo(165 / 210 - 1, 6)
    expect(drops(MONTHS[14])).toEqual([])
    expect(drops(LAST)).toEqual([])
  })

  it('le pire mois depuis un an, et depuis quand', () => {
    expect(alertsOf(history({ etf: { 15: 96 } })).find((alert) => alert.key === 'worst')).toMatchObject({ tag: 'warn', since: '', count: 15 })
    const seen = alertsOf(history({ etf: { 2: 90, 15: 88 } })).find((alert) => alert.key === 'worst')
    expect(seen).toMatchObject({ since: MONTHS[2], count: 13 })
    // Un mois pire il y a moins d'un an : rien
    expect(keys(history({ etf: { 8: 90, 15: 88 } }))).not.toContain('warn:worst')
  })
})

describe('info: bon à savoir', () => {
  it('le meilleur mois depuis un an', () => {
    expect(alertsOf(history({ etf: { 15: 107 } })).find((alert) => alert.key === 'best')).toMatchObject({ tag: 'info', since: '', count: 15 })
  })

  it('un montant rond dépassé pour la première fois', () => {
    const up = { cash: { 14: 3000, 15: 8000 } }
    expect(alertsOf(history(up)).find((alert) => alert.key === 'milestone')).toMatchObject({ amount: 20000 })
    expect(keys(history({ cash: { 9: 9000, 14: 3000, 15: 8000 } }))).not.toContain('info:milestone')
    expect([4999, 12000, 99000, 263000, 512000, 1200000].map(roundBelow)).toEqual([4500, 10000, 90000, 250000, 500000, 1000000])
  })
})

describe('MonthReviewAlerts.vue', () => {
  const show = (table, flows = inout()) =>
    mount(MonthReviewAlerts, {
      props: { review: monthReview(table, flows, LAST, [], TODAY), history: table, inout: flows, today: TODAY },
      global: { plugins: [i18n], stubs: { RouterLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } },
    })

  it('dit une phrase par alerte, avec son en-tête, et mène à la feuille pour corriger', () => {
    const wrapper = show(history({ etf: { 15: 96 } }), inout([LAST]))
    expect(wrapper.get('[data-testid="review-alert-contribution"] code').text()).toBe('fix:')
    expect(wrapper.get('[data-testid="review-alert-contribution"] a').attributes('href')).toBe('/googlesheet')
    expect(wrapper.get('[data-testid="review-alert-worst"]').text()).toContain('depuis le début de tes relevés (15 mois)')
    expect(wrapper.text()).not.toContain('monthReview.')
    expect(wrapper.text()).not.toMatch(/[{}]/)
  })

  it('sans alerte, le dit, et liste ce qui est vérifié', () => {
    const wrapper = show(history())
    expect(wrapper.get('[data-testid="review-alerts-none"]').text()).toBe('Rien à signaler.')
    expect(wrapper.findAll('[data-testid="review-alerts-checks"] li')).toHaveLength(9)
  })
})
