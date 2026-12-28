// @vitest-environment happy-dom
// Plan > Estate : la phrase qui donne l'année du décès estimé et le patrimoine prévu alors (views/EstatePage.vue).
import { RouterLinkStub, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'

const tables = vi.hoisted(() => ({ portfolio: null }))
vi.mock('../src/composables/useTable.js', async () => {
  const { ref } = await import('vue')
  return { useTable: (name) => ({ data: ref(name === 'portfolio' ? tables.portfolio : null), error: ref(null), reload: () => {} }) }
})

import { createPlan } from '../src/composables/usePlan.js'
import { usePlanFlows } from '../src/composables/usePlanFlows.js'
import { i18n } from '../src/i18n/index.js'
import { fireSettings } from '../src/lib/fireSettings.js'
import { formatAmount } from '../src/lib/format.js'
import { profileGoal } from '../src/lib/goal.js'
import EstatePage from '../src/views/EstatePage.vue'

const portfolio = {
  columns: ['Date', 'Asset', 'Sub Asset', 'Assets Master Currency', 'Liabilities Master Currency'],
  rows: [{ Date: '2026-01-15', Asset: 'fiat', 'Sub Asset': 'euro', 'Assets Master Currency': 100000, 'Liabilities Master Currency': null }],
}
const year = new Date().getFullYear()

let flows = null
const Probe = defineComponent({ setup: () => ((flows = usePlanFlows()), () => h('i')) })
function sentence({ fire = {}, monthly = 800, table = portfolio } = {}) {
  tables.portfolio = table
  fireSettings.value = fire
  profileGoal.value = { monthly, currency: 'EUR' }
  const Layout = defineComponent({ setup: () => (createPlan(), () => h('div', [h(EstatePage), h(Probe)])) })
  const line = mount(Layout, { global: { plugins: [i18n], stubs: { RouterLink: RouterLinkStub } } }).find('[data-testid="estate-estimate"]')
  return line.exists() ? line.text() : ''
}
afterEach(() => {
  fireSettings.value = {}
  profileGoal.value = {}
})

describe('Estate : ce que tu laisserais', () => {
  it('l’année du décès et le patrimoine, ceux du graphique de Your plan', () => {
    const text = sentence({ fire: { birthYear: year - 40, expenses: 1200 } })
    const last = flows.lifePath.value.at(-1)
    expect(last.year).toBe(year + 55)
    expect(text).toContain(`${formatAmount(last.total)} de patrimoine financier en ${year + 55}, à 95 ans`)
  })

  it('dit quand l’argent manque avant', () => {
    expect(sentence({ fire: { birthYear: year - 60, expenses: 90000 }, monthly: 0 })).toMatch(/serait épuisé en \d{4}, avant/)
  })

  it('demande l’année de naissance ou les dépenses ; rien sans patrimoine', () => {
    expect(sentence({ fire: { expenses: 1200 } })).toContain('année de naissance')
    expect(sentence({ fire: { birthYear: year - 40 } })).toContain('dépenses')
    expect(sentence({ table: null })).toBe('')
  })
})
