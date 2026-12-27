// @vitest-environment happy-dom
// Pages légales (views/LegalPage.vue, lib/legalPages.js).
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { i18n } from '../src/i18n/index.js'
import { guardTarget } from '../src/lib/access.js'
import { session } from '../src/lib/auth.js'
import { LEGAL_PATHS, LEGAL_SECTIONS, textBlocks } from '../src/lib/legalPages.js'
import LegalPage from '../src/views/LegalPage.vue'

const render = (page) => mount(LegalPage, { props: { page }, global: { plugins: [i18n], stubs: { RouterLink: true } } })
const fill = () => {
  session.loaded = true
  session.contactEmail = 'contact@example.com'
  session.legal = { name: 'Société Exemple', status: '', address: '1 rue Test', director: '', host: 'Hébergeur Exemple', mediator: 'Médiateur Exemple' }
}
afterEach(() => Object.assign(session, { loaded: false, contactEmail: '', legal: {} }))

describe('pages légales', () => {
  it('s’ouvrent sans compte', () => {
    for (const path of Object.values(LEGAL_PATHS)) expect(guardTarget({ path, fullPath: path }, { authenticated: false })).toBe(true)
  })

  it('affichent toutes leurs rubriques, avec l’éditeur, l’hébergeur et le médiateur du serveur', () => {
    fill()
    for (const page of Object.keys(LEGAL_PATHS)) {
      const wrapper = render(page)
      expect(wrapper.findAll('section')).toHaveLength(LEGAL_SECTIONS[page].length)
      expect(wrapper.find('[data-testid="legal-incomplete"]').exists(), page).toBe(false)
      expect(wrapper.text()).toContain('Société Exemple')
      expect(wrapper.text()).toContain('contact@example.com')
      expect(wrapper.text()).not.toMatch(/legal\.|[{}]|à compléter/)
    }
    expect(render('legal').text()).toContain('Hébergeur Exemple')
    expect(render('terms').text()).toContain('Médiateur Exemple')
  })

  it('disent ce qui manque tant que le serveur n’est pas réglé', () => {
    session.loaded = true
    const wrapper = render('legal')
    expect(wrapper.find('[data-testid="legal-incomplete"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('à compléter')
  })

  it('les mêmes rubriques dans les trois langues, sans une de trop', () => {
    for (const locale of ['fr', 'en', 'th']) {
      const messages = i18n.global.getLocaleMessage(locale).legal
      if (!messages) continue // langue chargée à la demande
      for (const page of Object.keys(LEGAL_PATHS)) expect(Object.keys(messages[page].sections)).toEqual(LEGAL_SECTIONS[page])
    }
  })

  it('sépare paragraphes et listes', () => {
    expect(textBlocks('Un\n- a\n- b\nDeux')).toEqual([
      { list: false, lines: ['Un'] },
      { list: true, lines: ['a', 'b'] },
      { list: false, lines: ['Deux'] },
    ])
  })
})
