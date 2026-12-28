// @vitest-environment happy-dom
// Your plan : liens entre les repères ①②③ et leurs champs (lib/planJump.js, components/plan/PlanMarkers.vue).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import PlanMarkers from '../src/components/plan/PlanMarkers.vue'
import { i18n } from '../src/i18n/index.js'
import { jumpTo, markerId, spotlight } from '../src/lib/planJump.js'

const markers = [
  { key: 'monthlyEnd', n: 1, label: 'Fin des versements', year: 2041, min: 2026, max: 2080, solved: true },
  { key: 'withdrawalStart', n: 2, label: 'Début de la consommation', year: 2042, min: 2027, max: 2080, solved: false },
]
const render = (props = {}) =>
  mount(PlanMarkers, { props: { markers, years: [2026, 2027, 2041, 2042], ...props }, global: { plugins: [i18n] }, attachTo: document.body })

let field = null
beforeEach(() => {
  vi.useFakeTimers()
  field = document.createElement('input')
  field.id = 'cible-monthlyEnd'
  document.body.append(field)
})
afterEach(() => {
  vi.runAllTimers()
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('liens entre les repères et leurs champs', () => {
  it('le nom du repère mène à son champ, encadré puis non', async () => {
    const wrapper = render()
    await wrapper.find('[data-testid="marker-link-monthlyEnd"]').trigger('click')
    expect(document.activeElement).toBe(field)
    expect(spotlight.value).toBe('cible-monthlyEnd')
    vi.advanceTimersByTime(2000)
    expect(spotlight.value).toBeNull()
  })

  it('le champ mène au rond du repère, qui prend le focus et s’encadre', async () => {
    const wrapper = render()
    jumpTo(markerId('withdrawalStart'))
    await nextTick()
    const slider = wrapper.find('[data-testid="marker-withdrawalStart"]')
    expect(document.activeElement).toBe(slider.element)
    expect(slider.classes()).toContain('outline-accent')
  })

  it('ne fait rien si l’arrivée n’est pas dans la page', () => {
    jumpTo('absent')
    expect(spotlight.value).toBeNull()
  })

  it('dit quand l’année est calculée, et demande l’année de naissance à la place de ③', () => {
    const wrapper = render({ noBirthYear: true })
    expect(wrapper.find('[data-testid="marker-link-monthlyEnd"]').text()).toContain('calculé')
    expect(wrapper.find('[data-testid="marker-link-withdrawalStart"]').text()).not.toContain('calculé')
    expect(wrapper.find('[data-testid="marker-link-birth-year"]').text()).toContain('année de naissance')
    expect(render().find('[data-testid="marker-link-birth-year"]').exists()).toBe(false)
  })

  it('se tire au-delà du bord droit : l’axe finit au décès, qu’on peut repousser', async () => {
    const wrapper = render({ years: [2077, 2078, 2079, 2080], markers: [{ key: 'death', n: 4, label: 'Décès estimé', year: 2080, min: 2060, max: 2085 }] })
    const slider = wrapper.find('[data-testid="marker-death"]')
    slider.element.closest('[data-track]').getBoundingClientRect = () => ({ left: 0, width: 400 })
    await slider.trigger('pointerdown')
    await slider.trigger('pointermove', { clientX: 620 })
    expect(slider.attributes('aria-valuenow')).toBe('2083')
    await slider.trigger('pointermove', { clientX: 5000 })
    await slider.trigger('pointerup')
    expect(wrapper.emitted('move')).toEqual([['death', 2085]])
  })
})
