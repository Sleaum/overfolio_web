// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import ConnectionSteps from '../src/components/ConnectionSteps.vue'
import { i18n } from '../src/i18n/index.js'
import { connectionSteps } from '../src/lib/connectionSteps.js'
import { readPreference, writePreference } from '../src/lib/preferences.js'

const NOW = '2026-12-06T15:00:00Z'
const config = { mode: 'public_link', values: { sheet_id: 'abc', doc_name: 'Feuille' }, updated_at: '2026-12-06T10:00:00Z' }
const model = (tables) => connectionSteps({ now: NOW, config, method: 'public_link', tabs: ['portfolio'], tables })
const DONE = model([{ name: 'portfolio', row_count: 10, synced_at: '2026-12-06T10:05:00Z' }])
const render = (steps = DONE) => mount(ConnectionSteps, { props: { model: steps }, global: { plugins: [i18n] } })
const screen = (wide) => {
  window.matchMedia = () => ({ matches: wide, addEventListener() {}, removeEventListener() {} })
}
/** Clic sur le titre : le navigateur ouvre ou ferme le bloc, puis le dit. */
async function toggle(wrapper) {
  const { element } = wrapper.get('details')
  element.open = !element.open
  await wrapper.get('details').trigger('toggle')
}

const before = window.matchMedia
beforeEach(() => writePreference('sheetSteps', null))
afterEach(() => {
  window.matchMedia = before
  writePreference('sheetSteps', null)
})

describe('« Ta feuille vers Overfolio », sous le menu de GoogleSheet', () => {
  it('ouvert sur grand écran ; replié, il dit encore où tu en es, et le navigateur s’en souvient', async () => {
    screen(true)
    const wrapper = render()
    expect(wrapper.get('details').element.open).toBe(true)
    expect(wrapper.find('[data-testid=connection-steps-state]').exists()).toBe(false)
    await toggle(wrapper)
    expect(wrapper.get('[data-testid=connection-steps-state]').text()).toBe('Tout est prêt')
    expect(readPreference('sheetSteps')).toBe('closed')
    expect(render().get('details').element.open).toBe(false) // page suivante
    await toggle(wrapper)
    expect(readPreference('sheetSteps')).toBeNull()
  })

  it('replié sur petit écran, avec l’étape en cours ; l’ouvrir ne change pas le choix du grand écran', async () => {
    screen(false)
    const wrapper = render(model([]))
    expect(wrapper.get('details').element.open).toBe(false)
    expect(wrapper.get('[data-testid=connection-steps-state]').text()).toBe('Étape 4 sur 4')
    await toggle(wrapper)
    expect(wrapper.get('details').element.open).toBe(true)
    expect(readPreference('sheetSteps')).toBeNull()
  })
})
