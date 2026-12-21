// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive } from 'vue'

// Feuille fictive (sans colonne Ticker) : la résidence et son prêt rangé sous « euro » dans son compte, un livret, des ETF
const fixture = vi.hoisted(() => {
  const row = (asset, sub, envelope, instrument, assets, debts = '') => ({
    Asset: asset,
    'Sub Asset': sub,
    Envelope: envelope,
    Instrument: instrument,
    'Assets Master Currency': assets,
    'Liabilities Master Currency': debts,
  })
  return {
    portfolio: {
      name: 'portfolio',
      columns: ['Asset', 'Sub Asset', 'Envelope', 'Instrument', 'Assets Master Currency', 'Liabilities Master Currency'],
      rows: [
        row('real estate', 'Residence', 'Maison', 'House', 250000),
        row('real estate', 'euro', 'Maison', 'Mortgage', '', -150000),
        row('fiat', 'euro', 'Livret A', 'Livret A', 12000),
        row('public equity', 'etf', 'PEA', 'ETF World', 30000),
      ],
    },
    route: { hash: '' },
  }
})

vi.mock('vue-router', () => ({ useRoute: () => fixture.route }))
vi.mock('../src/composables/useTable.js', async () => {
  const { ref } = await import('vue')
  return { useTable: () => ({ data: ref(fixture.portfolio), loading: ref(false), error: ref(null) }) }
})

const { default: UsageMenuSettings } = await import('../src/components/UsageMenuSettings.vue')
const { i18n } = await import('../src/i18n/index.js')
const { usageSetting } = await import('../src/lib/usageWealth.js')

const render = (page = 'snapshot') => mount(UsageMenuSettings, { props: { page }, global: { plugins: [i18n] } })
const box = (wrapper, testid) => wrapper.find(`[data-testid="${testid}"] input[type="checkbox"]`).element

afterEach(() => {
  vi.restoreAllMocks()
  fixture.route = reactive({ hash: '' })
})

describe('« Ce qui compte comme patrimoine d’usage » sous le menu de Charts', () => {
  it('une case par type d’actif et par sous-type, cochée pour l’usage', () => {
    const wrapper = render()
    expect(wrapper.find('[data-testid="usage-menu"]').exists()).toBe(true)
    // La résidence (sous-type d'usage par défaut) et son prêt, rangé dans le même compte, qui la suit
    expect(box(wrapper, 'usage-sub-real estate-Residence').checked).toBe(true)
    expect(box(wrapper, 'usage-sub-real estate-euro').checked).toBe(true)
    expect(wrapper.find('[data-testid="usage-sub-real estate-euro"]').text()).toContain('Suit Residence')
    expect(box(wrapper, 'usage-asset-real estate').checked).toBe(true)
    // Le livret et les ETF : financiers
    expect(box(wrapper, 'usage-sub-fiat-euro').checked).toBe(false)
    expect(box(wrapper, 'usage-asset-public equity').checked).toBe(false)
    expect(wrapper.text()).toContain('2 en financier · 2 en usage')
  })

  it('décocher un sous-type le passe en financier ; cocher un type d’actif coche tous ses sous-types', async () => {
    const set = vi.spyOn(usageSetting, 'set').mockImplementation(() => Promise.resolve(true))
    const wrapper = render()
    await wrapper.find('[data-testid="usage-sub-real estate-euro"] input').setValue(false)
    expect(set.mock.calls[0][0]).toContain('!real estate › euro')
    await wrapper.find('[data-testid="usage-asset-public equity"] input').setValue(true)
    expect(set.mock.calls[1][0]).toContain('public equity › etf')
  })

  it('montants nets sur les pages que le bouton Brut / Net ne change pas', () => {
    const wrapper = render('performance')
    expect(wrapper.text()).toContain('Montant net')
  })

  it('ouvert par un lien vers #patrimoine-usage', () => {
    fixture.route = reactive({ hash: '#patrimoine-usage' })
    const wrapper = render()
    expect(wrapper.find('details').attributes('open')).toBeDefined()
  })
})
