// @vitest-environment happy-dom
// Valeur d'aujourd'hui / valeur courante, en haut du menu de Plan (components/plan/PlanUnitToggle.vue).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

vi.mock('../src/composables/usePlan.js', () => ({ usePlan: () => ({ current: ref({ inflation: 2 }) }) }))
const { default: PlanUnitToggle } = await import('../src/components/plan/PlanUnitToggle.vue')
const { i18n } = await import('../src/i18n/index.js')
const { planUnit, setPlanUnit } = await import('../src/lib/plan.js')

const render = (props) => mount(PlanUnitToggle, { props, global: { plugins: [i18n] } })
afterEach(() => setPlanUnit('real'))

describe('bouton valeur d’aujourd’hui / courante de Plan', () => {
  it('change l’unité de toute la rubrique et sa phrase', async () => {
    const wrapper = render({ applies: true })
    expect(wrapper.text()).toContain('Inflation déduite (2 % par an)')
    await wrapper.findAll('button')[1].trigger('click')
    expect(planUnit.value).toBe('nominal')
    expect(wrapper.text()).toContain('Inflation comprise')
  })

  it('laisse la place à une phrase sur une page qui ne projette rien', () => {
    const wrapper = render({ applies: false })
    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.text()).toContain('mesure des risques')
  })
})
