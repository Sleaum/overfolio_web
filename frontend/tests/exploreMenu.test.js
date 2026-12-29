// @vitest-environment happy-dom
// Menu d'Explore : trois entrées au même niveau (lib/explore.js) ; pages de Macro et de Resources en onglets, et Taxes en
// bêta dans ceux de Performance (components/PageTabs.vue).
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import PageTabs from '../src/components/PageTabs.vue'
import { i18n } from '../src/i18n/index.js'
import { EXPLORE_MENU } from '../src/lib/explore.js'
import MacroLayout from '../src/views/MacroLayout.vue'
import ResourcesLayout from '../src/views/ResourcesLayout.vue'

async function render(component, props, path) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:all(.*)', component: { template: '<p />' } }] })
  await router.push(path)
  return { router, wrapper: mount(component, { props, global: { plugins: [router, i18n] } }) }
}

describe('menu d’Explore', () => {
  it('Allocation, Macro et Resources, au même niveau ; leurs pages en onglets', async () => {
    expect(EXPLORE_MENU.map((item) => [item.title, item.to, Boolean(item.beta)])).toEqual([
      ['Allocation', '/explore/classic', false],
      ['Macro', '/macro/overview', true],
      ['Resources', '/resources', true],
    ])
    const { router, wrapper } = await render(MacroLayout, {}, '/macro/rates')
    expect(wrapper.findAll('aside a')).toHaveLength(3)
    expect(wrapper.find('aside [aria-current="page"]').text()).toContain('Macro')
    const tabs = wrapper.find('[data-testid="page-tabs"]')
    expect(tabs.findAll('a')).toHaveLength(8)
    expect(tabs.find('[aria-current="page"]').text()).toBe('Rates')
    await router.push('/macro/markets')
    expect(tabs.find('[aria-current="page"]').text()).toBe('Markets')
  })

  it('Resources : un onglet par actif', async () => {
    const { wrapper } = await render(ResourcesLayout, {}, '/resources/etfs')
    expect(wrapper.find('aside [aria-current="page"]').text()).toContain('Resources')
    expect(wrapper.find('[data-testid="page-tabs"] [aria-current="page"]').text()).toBe('ETFs & funds')
  })

  it('Taxes est en bêta dans les onglets de Performance', async () => {
    const { wrapper } = await render(PageTabs, { page: 'taxes' }, '/charts/taxes')
    const beta = wrapper.findAll('a').filter((tab) => tab.text().includes('Bêta'))
    expect(beta.map((tab) => tab.attributes('href'))).toEqual(['/charts/taxes'])
  })
})
