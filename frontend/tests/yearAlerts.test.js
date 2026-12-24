// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import YearAlerts from '../src/components/YearAlerts.vue'
import { i18n } from '../src/i18n/index.js'
import { yearAlerts } from '../src/lib/yearAlerts.js'

// Bilan inventé ; history sans colonnes de prix : pas d'alerte de baisse (voir priceMoves.test.js)
const review = (extra = {}) => ({
  start: { iso: '2025-12-31', key: '2025-12' },
  end: { iso: '2026-12-31', key: '2026-12' },
  dates: Array.from({ length: 13 }, (_, i) => String(i)),
  change: 100,
  flows: { inflows: 50, outflows: 0, taxes: 0 },
  returns: { twr: 0.05, maxDrawdown: { depth: -0.02, peakIso: '2026-03-31', troughIso: '2026-04-30' } },
  wealth: { end: { gross: 1000, financial: 1000 } },
  ...extra,
})
const keys = (value) => yearAlerts(value, { columns: [], rows: [] }).map((alert) => `${alert.tag}:${alert.key}`)

describe('yearAlerts', () => {
  it('rien à signaler', () => {
    expect(keys(review())).toEqual([])
    expect(yearAlerts(null)).toEqual([])
  })

  it('une mauvaise année : relevés manquants, baisse, perte, retraits, impôts', () => {
    const bad = review({
      dates: ['a', 'b'],
      change: -100,
      flows: { inflows: 0, outflows: 40, taxes: 10 },
      returns: { twr: -0.08, maxDrawdown: { depth: -0.15, peakIso: '2026-01-31', troughIso: '2026-10-31' } },
    })
    expect(keys(bad)).toEqual(['fix:gaps', 'warn:decline', 'warn:loss', 'warn:drawdown', 'warn:withdrawals', 'info:taxes'])
    expect(yearAlerts(bad, { columns: [], rows: [] })[0].count).toBe(11)
  })
})

describe('YearAlerts.vue', () => {
  it('affiche l’année, les en-têtes et les phrases', () => {
    const wrapper = mount(YearAlerts, {
      props: { review: review({ year: '2026', change: -100, flows: { inflows: 0, outflows: 40, taxes: 10 } }), history: { columns: [], rows: [] } },
      global: { plugins: [i18n] },
    })
    expect(wrapper.text()).toContain('Alertes de l’année 2026')
    expect(wrapper.get('[data-testid="year-alert-decline"] code').text()).toBe('warn:')
    expect(wrapper.text()).not.toContain('yearAlerts.')
  })
})
