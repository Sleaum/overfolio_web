// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'

const tables = vi.hoisted(() => ({ portfolio: null }))
vi.mock('../src/components/charts/BaseChart.vue', () => ({ default: { name: 'BaseChart', props: ['option'], template: '<div class="chart" />' } }))
vi.mock('../src/composables/useTable.js', async () => {
  const { ref: r } = await import('vue')
  return { useTable: (name) => ({ data: r(name === 'portfolio' ? tables.portfolio : null), error: r(name === 'portfolio' ? null : new Error('absente')), reload: () => {} }) }
})
const saved = vi.hoisted(() => [])
vi.mock('../src/lib/api.js', async (original) => ({ ...(await original()), saveProfile: async (patch) => void saved.push(patch) }))

// Les anneaux de ta cible (ECharts) n'ont pas de dessin dans jsdom
vi.mock('../src/components/AssetRing.vue', () => ({ default: { render: () => null } }))

import PlanForm from '../src/components/plan/PlanForm.vue'
import PlanUndo from '../src/components/plan/PlanUndo.vue'
import PlanSummary from '../src/components/plan/PlanSummary.vue'
import { useExpenses } from '../src/composables/useExpenses.js'
import { createPlan, usePlan } from '../src/composables/usePlan.js'
import { i18n } from '../src/i18n/index.js'
import { estateSettings } from '../src/lib/estateSettings.js'
import { fireSettings } from '../src/lib/fireSettings.js'
import { FIELD_PAGES, requestedGroup } from '../src/lib/planForm.js'
import { clearHistory } from '../src/lib/planHistory.js'
import { profileGoal } from '../src/lib/goal.js'
import { modelTarget } from '../src/lib/modelTarget.js'
import { market } from '../src/lib/market.js'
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
const Probe = defineComponent({
  setup() {
    plan = usePlan()
    spending = useExpenses().expenses
    return () => h('i')
  },
})
const Layout = defineComponent({
  setup() {
    createPlan()
    return () => h('div', [h(PlanSummary), h(PlanForm), h(PlanUndo), h(Probe)])
  },
})
const render = () => mount(Layout, { global: { plugins: [i18n] } })
const button = (wrapper, id) => wrapper.find(`[data-testid="${id}"]`)

const thisYear = new Date().getFullYear()

beforeEach(() => {
  modelTarget.value = modelTarget.value && { ...modelTarget.value, monthlyEnd: null, withdrawalStart: null, split: {}, lastAge: null }
  market.value = {}
  saved.length = 0
  profileGoal.value = { monthly: 800, currency: 'EUR' }
})
afterEach(() => {
  clearHistory()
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
    expect(button(wrapper, 'plan-summary-savings').text()).toContain('800')
    expect(wrapper.findAll('[data-testid="plan-summary"] input')).toHaveLength(0)
  })

  it('chaque information a un seul champ', () => {
    const wrapper = render()
    const ids = wrapper.findAll('[data-testid="plan-form"] input[id], [data-testid="plan-form"] select').map((field) => field.attributes('id'))
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ['plan-source', 'fire-depenses', 'fire-naissance', 'plan-monthly', 'cible-monthlyEnd', 'cible-withdrawalStart', 'cible-lastAge']) expect(ids).toContain(id)
    for (const id of ['plan-withdrawalRate', 'sim-pret', 'sim-hausse', 'plan-rate', 'plan-date', 'plan-amount', 'sim-frais', 'cible-withdrawal', 'fire-retraite', 'fire-pension', 'sim-duree', 'fire-temps-partiel']) expect(ids).not.toContain(id)
  })

  it('finit par ta cible puis la comparaison avec aujourd’hui ; la synthèse reprend la cible', () => {
    const wrapper = render()
    expect(wrapper.find('#plan-group-target').exists()).toBe(true)
    expect(wrapper.find('#titre-ecarts').exists()).toBe(true)
    expect(button(wrapper, 'cible-pages').text()).toContain('Projection')
    expect(button(wrapper, 'plan-summary-target').text()).toContain('–')
  })

  it('écrit le résultat sous les champs qui le donnent et dit quelles pages les utilisent', () => {
    fireSettings.value = { expenses: 20000 }
    const wrapper = render()
    const goal = wrapper.find('[data-testid="plan-group-savings"] [data-testid="plan-block-goal"]')
    for (const id of ['plan-start', 'plan-monthly', 'cible-monthlyEnd']) expect(goal.find(`#${id}`).exists()).toBe(true)
    expect(wrapper.find('.bg-accent-wash[data-testid^="plan-block"]').exists()).toBe(false)
    expect(button(wrapper, 'plan-result-goal').text()).toMatch(/^=/)
    expect(button(wrapper, 'plan-monthlyGrowth-pages').text()).toContain('Flow')
    // Le tableau des hypothèses dit lui-même quelles pages l'utilisent
    expect(wrapper.find('[data-testid="plan-market"]').text()).toContain('Projection')
    for (const field of wrapper.findAll('[data-testid="plan-form"] input[id], [data-testid="plan-form"] select')) {
      if (!field.element.closest('[data-testid="fire-pensions"]')) expect(FIELD_PAGES[field.attributes('id')]).toBeDefined() // réglages du graphique des pensions : à lui seul
    }
  })

  it('une valeur du plan s’enregistre ; une ancienne valeur de FIRE ne revient pas', async () => {
    fireSettings.value = { inflation: 3 }
    const wrapper = render()
    expect(plan.current.value.inflation).toBe(3)
    await type(wrapper, 'plan-inflation', '2.5')
    expect(plan.current.value.inflation).toBe(2.5)
    expect(saved).toContainEqual({ goal: expect.objectContaining({ inflation: 2.5 }) })
    expect(fireSettings.value.inflation).toBeUndefined()
  })

  it('un changement est enregistré, signalé, puis annulé : la valeur d’avant est enregistrée à son tour', async () => {
    const wrapper = render()
    expect(button(wrapper, 'plan-undo-bar').exists()).toBe(false)
    await type(wrapper, 'plan-monthly', '1200')
    expect(plan.current.value.monthly).toBe(1200)
    expect(saved).toHaveLength(1)
    expect(button(wrapper, 'plan-undo-bar').text()).toContain('Enregistré')
    expect(button(wrapper, 'plan-undo-bar').text()).toContain('Phase de capitalisation')
    await type(wrapper, 'plan-monthlyGrowth', '3')
    expect(button(wrapper, 'plan-undo').text()).toContain('2')
    await button(wrapper, 'plan-undo').trigger('click')
    await flushPromises()
    expect(plan.current.value.monthlyGrowth).toBe(0)
    await button(wrapper, 'plan-undo').trigger('click')
    await flushPromises()
    expect(wrapper.find('#plan-monthly').element.value).toBe('800')
    expect(saved.at(-1)).toEqual({ goal: expect.objectContaining({ monthly: 800 }) })
    expect(button(wrapper, 'plan-undo').exists()).toBe(false)
    expect(button(wrapper, 'plan-undo-bar').text()).toContain('Annulé')
    await button(wrapper, 'plan-undo-close').trigger('click')
    expect(button(wrapper, 'plan-undo-bar').exists()).toBe(false)
  })

  it('la hausse du versement est gardée sur le compte et compte dans le plan', async () => {
    const wrapper = render()
    const before = plan.current.value.amount
    await type(wrapper, 'plan-monthlyGrowth', '2')
    expect(saved.at(-1)).toEqual({ goal: expect.objectContaining({ monthlyGrowth: 2 }) })
    expect(plan.current.value.amount).toBeGreaterThan(before)
    expect(button(wrapper, 'plan-summary-savings').text()).toContain('+2')
  })

  it('les hypothèses de marché changent le rendement du plan et s’enregistrent sur le compte', async () => {
    const wrapper = render()
    // 90 000 en actions (7 − 0,3) et 10 000 en liquidités (2)
    expect(plan.current.value.rate).toBeCloseTo(0.9 * 6.7 + 0.1 * 2, 2)
    await wrapper.find('[data-testid="market-mu-fiat"]').setValue('12')
    await flushPromises()
    expect(plan.current.value.rate).toBeCloseTo(0.9 * 6.7 + 0.1 * 12, 2)
    expect(saved).toContainEqual({ market: { assets: { fiat: { mu: 12 } } } })
    await button(wrapper, 'market-toggle-public equity').trigger('click')
    await wrapper.find('[data-testid="market-fees-public equity-etf"]').setValue('1')
    expect(wrapper.find('[data-testid="market-net-public equity"]').text()).toContain('6')
  })

  it('les dépenses saisies remplacent l’ancienne valeur d’Estate, gardée tant qu’on n’a rien saisi', async () => {
    estateSettings.value = { lifestyle: 30000 }
    const wrapper = render()
    expect(spending.value.value).toBe(30000)
    await type(wrapper, 'fire-depenses', '36000')
    expect(spending.value.value).toBe(36000)
    expect(estateSettings.value.lifestyle ?? null).toBeNull()
  })

  it('montre la vie du plan : les chiffres, les repères ①②③④ au clavier et la dépense tenable à appliquer', async () => {
    fireSettings.value = { expenses: 40000, birthYear: thisYear - 40, pensions: { 64: 1000 } }
    const wrapper = render()
    await flushPromises()
    expect(wrapper.find('[data-testid="life-lasts"]').text()).toMatch(/ans/)
    // Vides : retraits à la retraite (64 ans), versements jusqu'à la veille
    const year = (key) => Number(wrapper.find(`[data-testid="marker-${key}"]`).attributes('aria-valuenow'))
    expect(year('withdrawalStart')).toBe(year('monthlyEnd') + 1)
    expect(year('retirement')).toBe(thisYear + 24)
    expect(year('withdrawalStart')).toBe(thisYear + 24)
    // L'objectif : le capital au début de la consommation, le même en haut, dans sa carte et dans la synthèse
    const amount = wrapper.find('[data-testid="life-capital"] p:nth-child(2)').text()
    expect(button(wrapper, 'plan-result-goal').text()).toContain(`(${thisYear + 24}) : ${amount}`)
    expect(button(wrapper, 'plan-summary-savings').text()).toContain(amount)
    await wrapper.find('[data-testid="marker-retirement"]').trigger('keydown', { key: 'ArrowRight' })
    expect(fireSettings.value.pensionAge).toBe(65)
    const before = year('monthlyEnd')
    await wrapper.find('[data-testid="marker-monthlyEnd"]').trigger('keydown', { key: 'ArrowLeft' })
    expect(modelTarget.value.monthlyEnd).toBe(before - 1)
    // ④ : 95 ans tant que le champ est vide, puis l'âge choisi, repris par son champ et le chiffre du haut
    expect(year('death')).toBe(thisYear + 55)
    await wrapper.find('[data-testid="marker-death"]').trigger('keydown', { key: 'PageDown' })
    expect(modelTarget.value.lastAge).toBe(90)
    expect(year('death')).toBe(thisYear + 50)
    expect(wrapper.find('#cible-lastAge').element.value).toBe('90')
    expect(wrapper.find('[data-testid="life-sustainable"]').text()).toContain('90 ans')
    await wrapper.find('[data-testid="life-apply"]').trigger('click')
    expect(fireSettings.value.expenses).not.toBe(40000)
  })

  it('répartit le versement par actif, et la pension se choisit dans son tableau', async () => {
    fireSettings.value = { birthYear: thisYear - 40 }
    const wrapper = render()
    // Sans cible : comme aujourd'hui (90 000 en actions, 10 000 en liquidités)
    expect(wrapper.find('[data-testid="split-share-public equity"]').element.value).toBe('90')
    await wrapper.find('[data-testid="split-amount-fiat"]').setValue('400')
    expect(modelTarget.value.split).toEqual({ 'public equity': 90, fiat: 50 })
    expect(wrapper.find('[data-testid="split-total"]').text()).toContain('140')
    await button(wrapper, 'split-reset').trigger('click')
    expect(modelTarget.value.split).toEqual({})
    await wrapper.find('[data-testid="pension-age-66"]').setValue(true)
    await wrapper.find('[data-testid="pension-amount-66"]').setValue('1500')
    expect(fireSettings.value).toMatchObject({ pensionAge: 66, pensions: { 66: 1500 } })
    expect(wrapper.find('[data-testid="pension-yearly-66"]').text()).toMatch(/18.000/)
    expect(wrapper.find('[data-testid="pension-yearly-62"]').text()).toBe('–')
  })

  it('montre dans la carte Retraite le total touché mois après mois, dès qu’une pension est saisie', async () => {
    fireSettings.value = { birthYear: thisYear - 40 }
    const wrapper = render()
    const box = wrapper.find('[data-testid="plan-group-you"] [data-testid="fire-pensions"]')
    expect(box.find('.chart').exists()).toBe(false)
    await wrapper.find('[data-testid="pension-amount-64"]').setValue('1000')
    await wrapper.find('[data-testid="pension-amount-66"]').setValue('1200')
    expect(box.find('.chart').exists()).toBe(true)
    // Deux âges : la phrase dit quand leurs courbes se croisent ; un seul : comment le voir
    const crossing = () => box.find('[data-testid="fire-pensions-crossing"]').text()
    expect(crossing()).toContain('à 76 ans pour le total touché')
    await box.find('[data-testid="fire-pensions-shown"] input').setValue(false)
    expect(fireSettings.value.pensionHidden).toEqual([64])
    expect(crossing()).toContain('deux âges')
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
