// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ChartHeader from '../src/components/charts/ChartHeader.vue'
import { i18n } from '../src/i18n/index.js'

const header = (props = {}, slots = {}) =>
  mount(ChartHeader, { props: { title: 'Un titre', titleId: 'titre-x', ...props }, slots, global: { plugins: [i18n] } })

describe('ChartHeader', () => {
  it('bouton Graphique / Tableau sur la première ligne, dans la dernière colonne', async () => {
    const wrapper = header({ note: 'Une phrase' })
    const button = wrapper.get('[data-testid=chart-view]')
    expect(button.classes()).toEqual(expect.arrayContaining(['row-start-1', 'col-start-2', 'justify-self-end']))
    expect(wrapper.get('#titre-x').text()).toBe('Un titre')
    expect(wrapper.text()).toContain('Une phrase')
    await button.findAll('button')[1].trigger('click')
    expect(wrapper.emitted('update:view')).toEqual([['table']])
  })

  it('un autre choix ne prend pas sa place', () => {
    const wrapper = header({}, { extra: '<button>Autre</button>' })
    expect(wrapper.get('[data-testid=chart-view]').classes()).toEqual(expect.arrayContaining(['row-start-1', 'col-start-2', 'lg:col-start-3']))
    expect(wrapper.text()).toContain('Autre')
  })

  it('rien à montrer : pas de bouton', () => {
    expect(header({ switchable: false }).find('[data-testid=chart-view]').exists()).toBe(false)
  })
})
