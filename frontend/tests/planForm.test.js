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

// Les anneaux de ta cible (ECharts) n'ont pas de dessin dans jsdom
vi.mock('../src/components/AssetRing.vue', () => ({ default: { render: () => null } }))

import PlanForm from '../src/components/plan/PlanForm.vue'
import PlanSummary from '../src/components/plan/PlanSummary.vue'
import { useExpenses } from '../src/composables/useExpenses.js'
import { createPlan, usePlan } from '../src/composables/usePlan.js'
import { i18n } from '../src/i18n/index.js'
import { estateSettings } from '../src/lib/estateSettings.js'
import { fireSettings } from '../src/lib/fireSettings.js'
import { FIELD_PAGES, requestedGroup } from '../src/lib/planForm.js'
import { profileGoal } from '../src/lib/goal.js'
import { savedSimulation } from '../src/lib/monteCarloSettings.js'
import { writePreference } from '../src/lib/preferences.js'

tables.portfolio = {
  columns: ['Date', 'Asset', 'Sub Asset', 'Assets Master Currency', 'Liabilities Master Currency'],
  rows: [
    { Date: '2026-01-15', Asset: 'public equity', 'Sub Asset': 'etf', 'Assets Master Currency': 90000, 'Liabilities Master Currency': null },
    { Date: '2026-01-15', Asset: 'fiat', 'Sub Asset': 'euro', 'Assets Master Currency': 10000, 'Liabilities Master Currency': null },
    { Date: '2026-01-15', Asset: 'real estate', 'Sub Asset': 'Residence', 'Assets Master Currency': 300000, 'Liabilities Master Currency': null },
  ],
}

let plan = null
let spending = null
const page = ref('projection')
const Probe = defineComponent({
  setup() {
    plan = usePlan()
    spending = useExpenses().expenses
    return () => h('i')
  },
})
const Layout = defineComponent({
  setup() {
    createPlan(() => page.value)
    return () => h('div', [h(PlanSummary, { units: true }), h(PlanForm), h(Probe)])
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
  estateSettings.value = {}
  writePreference('simulation', null)
  requestedGroup.value = null
})

async function type(wrapper, id, value) {
  const field = wrapper.find(`#${id}`)
  field.element.value = value
  await field.trigger('change')
  await flushPromises()
}

describe('page « Your plan » et synthèse', () => {
  it('résume le plan et part du patrimoine financier net, sans la résidence', () => {
    const wrapper = render()
    expect(plan.current.value.start).toBe(100000)
    expect(button(wrapper, 'plan-summary-goal').text()).toContain('800')
    expect(wrapper.findAll('[data-testid="plan-summary"] input')).toHaveLength(0)
  })

  it('chaque information a un seul champ', () => {
    const wrapper = render()
    const ids = wrapper.findAll('[data-testid="plan-form"] input, [data-testid="plan-form"] select').map((field) => field.attributes('id'))
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ['plan-amount', 'plan-source', 'fire-depenses', 'fire-naissance', 'sim-frais', 'sim-duree', 'cible-withdrawal']) expect(ids).toContain(id)
  })

  it('finit par ta cible puis la comparaison avec aujourd’hui ; la synthèse reprend la cible', () => {
    const wrapper = render()
    expect(wrapper.find('#plan-group-target').exists()).toBe(true)
    expect(wrapper.find('#titre-ecarts').exists()).toBe(true)
    expect(button(wrapper, 'cible-pages').text()).toContain('Projection')
    expect(button(wrapper, 'plan-summary-target').text()).toContain('–')
  })

  it('encadre ensemble les champs liés et dit quelles pages les utilisent', () => {
    fireSettings.value = { expenses: 20000 }
    const wrapper = render()
    const goal = wrapper.find('[data-testid="plan-linked-goal"]')
    for (const id of ['plan-start', 'plan-monthly', 'plan-date', 'plan-amount']) expect(goal.find(`#${id}`).exists()).toBe(true)
    expect(wrapper.find('[data-testid="plan-linked-fire"] #plan-withdrawalRate').exists()).toBe(true)
    expect(button(wrapper, 'plan-result-fire').text()).toMatch(/500.000/)
    expect(button(wrapper, 'sim-frais-pages').text()).toContain('Monte Carlo')
    for (const field of wrapper.findAll('[data-testid="plan-form"] input, [data-testid="plan-form"] select')) expect(FIELD_PAGES[field.attributes('id')]).toBeDefined()
  })

  it('une valeur du plan s’enregistre ; une ancienne valeur de FIRE ne revient pas', async () => {
    fireSettings.value = { inflation: 3 }
    const wrapper = render()
    expect(plan.current.value.inflation).toBe(3)
    await type(wrapper, 'plan-inflation', '2.5')
    expect(plan.base.value.inflation).toBe(2.5)
    expect(saved).toContainEqual({ goal: expect.objectContaining({ inflation: 2.5 }) })
    expect(fireSettings.value.inflation).toBeUndefined()
  })

  it('un essai ne s’enregistre que si on le garde, et grise les autres champs', async () => {
    const wrapper = render()
    await button(wrapper, 'plan-try').trigger('click')
    expect(wrapper.find('#fire-naissance').attributes('disabled')).toBeDefined()
    await type(wrapper, 'plan-monthly', '1200')
    expect(plan.current.value.monthly).toBe(1200)
    expect(plan.base.value.monthly).toBe(800)
    expect(saved).toEqual([])
    expect(button(wrapper, 'plan-summary-goal').find('dd.text-warning').exists()).toBe(true)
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
    await button(wrapper, 'plan-monthly-solve').trigger('click')
    await flushPromises()
    expect(plan.base.value.solved).toBe('monthly')
  })

  it('les frais et la durée des retraits sont gardés dans le navigateur', async () => {
    const wrapper = render()
    await type(wrapper, 'sim-frais', '0.5')
    await type(wrapper, 'sim-duree', '40')
    expect(savedSimulation('EUR')).toMatchObject({ fees: 0.5, withdrawalYears: 40 })
  })

  it('les dépenses saisies remplacent l’ancienne valeur d’Estate, gardée tant qu’on n’a rien saisi', async () => {
    estateSettings.value = { lifestyle: 30000 }
    const wrapper = render()
    expect(spending.value.value).toBe(30000)
    await type(wrapper, 'fire-depenses', '36000')
    expect(spending.value.value).toBe(36000)
    expect(estateSettings.value.lifestyle ?? null).toBeNull()
  })

  it('un titre de la synthèse demande son groupe à la page', async () => {
    const wrapper = render()
    await button(wrapper, 'plan-link-you').trigger('click')
    // La page est là : la demande est servie aussitôt
    await flushPromises()
    expect(requestedGroup.value).toBeNull()
    expect(wrapper.find('#plan-group-you').exists()).toBe(true)
  })
})
