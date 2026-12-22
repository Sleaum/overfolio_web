// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'

const tables = vi.hoisted(() => ({ portfolio: null }))
vi.mock('../src/composables/useTable.js', async () => {
  const { ref: r } = await import('vue')
  return { useTable: (name) => ({ data: r(name === 'portfolio' ? tables.portfolio : null), error: r(name === 'portfolio' ? null : new Error('absente')), reload: () => {} }) }
})
const saved = vi.hoisted(() => [])
vi.mock('../src/lib/api.js', async (original) => ({ ...(await original()), saveProfile: async (patch) => void saved.push(patch) }))

import PlanBar from '../src/components/plan/PlanBar.vue'
import { createPlan, usePlan } from '../src/composables/usePlan.js'
import { i18n } from '../src/i18n/index.js'
import { fireSettings } from '../src/lib/fireSettings.js'
import { profileGoal } from '../src/lib/goal.js'

tables.portfolio = {
  columns: ['Date', 'Asset', 'Sub Asset', 'Assets Master Currency', 'Liabilities Master Currency'],
  rows: [
    { Date: '2026-01-15', Asset: 'public equity', 'Sub Asset': 'etf', 'Assets Master Currency': 90000, 'Liabilities Master Currency': null },
    { Date: '2026-01-15', Asset: 'fiat', 'Sub Asset': 'euro', 'Assets Master Currency': 10000, 'Liabilities Master Currency': null },
    { Date: '2026-01-15', Asset: 'real estate', 'Sub Asset': 'Residence', 'Assets Master Currency': 300000, 'Liabilities Master Currency': null },
  ],
}

let plan = null
const page = ref('projection')
const Probe = defineComponent({
  setup() {
    plan = usePlan()
    return () => h('i')
  },
})
const Layout = defineComponent({
  setup() {
    createPlan(() => page.value)
    return () => h('div', [h(PlanBar, { units: true }), h(Probe)])
  },
})
const render = () => mount(Layout, { global: { plugins: [i18n] } })
const button = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)

beforeEach(() => {
  saved.length = 0
  page.value = 'projection'
  profileGoal.value = { amount: 400000, date: '2045-12-31', monthly: 800, currency: 'EUR' }
})
afterEach(() => {
  plan?.dropTrial()
  profileGoal.value = {}
  fireSettings.value = {}
})

describe('bandeau « Ton plan »', () => {
  it('résume le plan et part du patrimoine financier net, sans la résidence', () => {
    const wrapper = render()
    expect(plan.current.value.start).toBe(100000)
    expect(button(wrapper, 'plan-monthly').text()).toContain('800')
    expect(wrapper.find('#plan-panneau').exists()).toBe(false)
  })

  it('« Modifier » change le plan partout et l’enregistre ; une ancienne valeur de FIRE ne revient pas', async () => {
    fireSettings.value = { inflation: 3 }
    const wrapper = render()
    expect(plan.current.value.inflation).toBe(3)
    await button(wrapper, 'plan-edit').trigger('click')
    expect(wrapper.findAll('#plan-panneau input').length + wrapper.findAll('#plan-panneau select').length).toBe(8)
    const field = wrapper.find('#plan-inflation')
    field.element.value = '2.5'
    await field.trigger('change')
    await flushPromises()
    expect(plan.base.value.inflation).toBe(2.5)
    expect(saved).toContainEqual({ goal: expect.objectContaining({ inflation: 2.5 }) })
    expect(fireSettings.value.inflation).toBeUndefined()
  })

  it('un essai ne vaut que pour sa page, et ne s’enregistre que si on le garde', async () => {
    const wrapper = render()
    await button(wrapper, 'plan-try').trigger('click')
    const field = wrapper.find('#plan-monthly')
    field.element.value = '1200'
    await field.trigger('change')
    expect(plan.current.value.monthly).toBe(1200)
    expect(plan.base.value.monthly).toBe(800)
    expect(saved).toEqual([])
    page.value = 'fire'
    expect(plan.current.value.monthly).toBe(800)
    page.value = 'projection'
    await flushPromises()
    await button(wrapper, 'plan-keep').trigger('click')
    await flushPromises()
    expect(plan.base.value.monthly).toBe(1200)
    expect(plan.trial.value).toBeNull()
    expect(saved).toHaveLength(1)
  })

  it('« Revenir au plan » efface l’essai', async () => {
    const wrapper = render()
    plan.setTrial('monthly', 2000)
    await flushPromises()
    await button(wrapper, 'plan-drop').trigger('click')
    expect(plan.current.value.monthly).toBe(800)
    expect(saved).toEqual([])
  })

  it('« Calculer » vide un champ : le site trouve sa valeur', async () => {
    const wrapper = render()
    await button(wrapper, 'plan-edit').trigger('click')
    await button(wrapper, 'plan-monthly-solve').trigger('click')
    await flushPromises()
    expect(plan.base.value.solved).toBe('monthly')
    expect(button(wrapper, 'plan-monthly').text()).toContain('calculé')
  })
})
