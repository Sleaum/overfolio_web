// @vitest-environment happy-dom
// Menu d'Explore : trois entrées, les pages de celle qui est ouverte dépliées dessous (components/SectionLayout.vue) ;
// onglets de Performance : Taxes en bêta (components/PageTabs.vue).
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import PageTabs from '../src/components/PageTabs.vue'
import SectionLayout from '../src/components/SectionLayout.vue'
import { i18n } from '../src/i18n/index.js'
import { EXPLORE_MENU, EXPLORE_WIDTH } from '../src/lib/explore.js'

async function render(component, props, path) {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:all(.*)', component: { template: '<p />' } }] })
  await router.push(path)
  return { router, wrapper: mount(component, { props, global: { plugins: [router, i18n] } }) }
}

describe('menu d’Explore', () => {
  it('Allocation, Macro et Resources ; seul le sous-menu de l’entrée ouverte est déplié', async () => {
    expect(EXPLORE_MENU.map((item) => [item.title, item.to, Boolean(item.beta)])).toEqual([
      ['Allocation', '/explore/classic', false],
      ['Macro', '/macro/overview', true],
      ['Resources', '/resources', true],
    ])
    const { router, wrapper } = await render(SectionLayout, { title: 'Explore', items: EXPLORE_MENU, width: EXPLORE_WIDTH }, '/macro/rates')
    const submenus = () => wrapper.findAll('[data-testid="submenu"]')
    expect(submenus()).toHaveLength(1)
    expect(submenus()[0].findAll('a')).toHaveLength(8)
    expect(submenus()[0].find('[aria-current="page"]').text()).toBe('Rates')
    expect(wrapper.find('[aria-current="true"]').text()).toContain('Macro')
    await router.push('/resources/etfs')
    expect(submenus()[0].find('[aria-current="page"]').text()).toBe('ETFs & funds')
    expect(wrapper.find('[data-testid="submenu-row"] [aria-current="page"]').text()).toBe('ETFs & funds')
  })

  it('Taxes est en bêta dans les onglets de Performance', async () => {
    const { wrapper } = await render(PageTabs, { page: 'taxes' }, '/charts/taxes')
    const beta = wrapper.findAll('a').filter((tab) => tab.text().includes('Bêta'))
    expect(beta.map((tab) => tab.attributes('href'))).toEqual(['/charts/taxes'])
  })
})
