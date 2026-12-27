// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import BottomBar from '../src/components/BottomBar.vue'
import { i18n } from '../src/i18n/index.js'
import { session } from '../src/lib/auth.js'
import { startDemo, stopDemo } from '../src/lib/demo.js'
import { MAIN_MENU, isMenuActive } from '../src/lib/mainMenu.js'

async function bar(path = '/charts/flow') {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:all(.*)*', component: { template: '<div />' } }] })
  await router.push(path)
  const wrapper = mount(BottomBar, { global: { plugins: [router, i18n] } })
  await flushPromises()
  return { wrapper, router }
}

const panel = (wrapper) => wrapper.get('[data-testid="bottom-bar-panel"]')
const accountButton = (wrapper) => wrapper.get('[data-testid="bottom-bar-account-button"]')

describe('barre du bas', () => {
  beforeEach(() => {
    stopDemo()
    Object.assign(session, { loaded: true, authenticated: true, level: 'full', user: { email: 'demo@example.com', name: 'Démo', picture: '' } })
  })

  it('montre les quatre rubriques et le compte, celle de la page marquée', async () => {
    const { wrapper } = await bar('/charts/flow')
    const links = wrapper.findAll('[data-testid="bottom-bar"] a')
    expect(links).toHaveLength(MAIN_MENU.length)
    expect(links.filter((link) => link.attributes('aria-current') === 'page').map((link) => link.text())).toEqual(['Charts'])
    expect(accountButton(wrapper).text()).toBe('Compte')
  })

  it('Compte ouvre les réglages ; Échap et un changement de page les ferment', async () => {
    const { wrapper, router } = await bar()
    const expanded = () => accountButton(wrapper).attributes('aria-expanded')
    expect(expanded()).toBe('false')
    await accountButton(wrapper).trigger('click')
    expect(expanded()).toBe('true')
    expect(panel(wrapper).text()).toContain('demo@example.com')
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await flushPromises()
    expect(expanded()).toBe('false')
    await accountButton(wrapper).trigger('click')
    await router.push('/plan')
    await flushPromises()
    expect(expanded()).toBe('false')
  })

  it('un visiteur lit « Connexion »', async () => {
    Object.assign(session, { authenticated: false, user: null, level: '' })
    const { wrapper } = await bar('/')
    expect(accountButton(wrapper).text()).toBe('Connexion')
  })

  it('pendant la démo, une rubrique fermée le dit', async () => {
    startDemo('family')
    const { wrapper } = await bar()
    const plan = wrapper.findAll('[data-testid="bottom-bar"] a').find((link) => link.text().startsWith('Plan'))
    expect(plan.find('.sr-only').exists()).toBe(true)
  })

  it('une rubrique ne prend pas une adresse qui commence pareil', () => {
    expect(isMenuActive(MAIN_MENU[1], '/charts/flow')).toBe(true)
    expect(isMenuActive(MAIN_MENU[1], '/charts-autre')).toBe(false)
  })
})
