// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'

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
const { usageSetting, usageSubtypes } = await import('../src/lib/usageWealth.js')

const render = (page = 'snapshot') => mount(UsageMenuSettings, { props: { page }, global: { plugins: [i18n] } })
const line = (wrapper, testid) => wrapper.get(`[data-testid="${testid}"]`)
// Côté allumé de la première bascule de la ligne : 'financial', 'usage', ou null (partagé)
const side = (wrapper, testid) => line(wrapper, testid).get('[role="group"]').element.querySelector('[aria-pressed="true"]')?.dataset.side ?? null
const pick = (wrapper, testid, name) => line(wrapper, testid).get(`[data-side="${name}"]`).trigger('click')

afterEach(() => {
  vi.restoreAllMocks()
  fixture.route = reactive({ hash: '' })
})

describe('« Financier ou usage » sous le menu de Charts', () => {
  it('deux boutons par type d’actif et par sous-type, un seul allumé', () => {
    const wrapper = render()
    // La résidence (sous-type d'usage par défaut) et son prêt, rangé dans le même compte, qui la suit
    expect(side(wrapper, 'usage-sub-real estate-Residence')).toBe('usage')
    expect(side(wrapper, 'usage-sub-real estate-euro')).toBe('usage')
    expect(side(wrapper, 'usage-asset-real estate')).toBe('usage')
    // Le livret et les ETF : financiers
    expect(side(wrapper, 'usage-sub-fiat-euro')).toBe('financial')
    expect(side(wrapper, 'usage-asset-public equity')).toBe('financial')
    expect(line(wrapper, 'usage-sub-fiat-euro').findAll('[role="group"] button').map((button) => button.attributes('aria-label'))).toEqual(['Financier', 'Usage'])
  })

  it('en tête, le montant de chaque côté et la barre', () => {
    const wrapper = render('performance') // montants nets
    const digits = (testid) => line(wrapper, testid).text().replace(/\D/g, '')
    expect(digits('usage-menu-financial')).toBe('42000')
    expect(digits('usage-menu-usage')).toBe('100000')
    expect(wrapper.find('[data-testid="usage-menu-bar"]').exists()).toBe(true)
  })

  it('le nom déplie le contenu et la remarque ; un choix inhabituel porte un triangle', async () => {
    const wrapper = render()
    const loan = line(wrapper, 'usage-sub-real estate-euro')
    expect(loan.find('[data-testid="usage-info"]').exists()).toBe(true)
    expect(loan.find('[data-testid="usage-detail"]').exists()).toBe(false)
    await loan.get('button[aria-expanded]').trigger('click')
    expect(loan.get('[data-testid="usage-detail"]').text()).toContain('Suit Residence')
    expect(loan.get('[data-testid="usage-detail"]').text()).toContain('Mortgage')
    expect(line(wrapper, 'usage-sub-fiat-euro').find('[data-testid="usage-info"]').exists()).toBe(false)

    const before = usageSubtypes.value
    usageSubtypes.value = ['public equity › etf']
    await nextTick()
    expect(line(wrapper, 'usage-sub-public equity-etf').find('[data-testid="usage-warn"]').exists()).toBe(true)
    usageSubtypes.value = before
  })

  it('mettre un sous-type en financier le détache ; un type d’actif choisit pour tous ses sous-types', async () => {
    const set = vi.spyOn(usageSetting, 'set').mockImplementation(() => Promise.resolve(true))
    const wrapper = render()
    await pick(wrapper, 'usage-sub-real estate-euro', 'usage') // déjà en usage : rien
    expect(set).not.toHaveBeenCalled()
    await pick(wrapper, 'usage-sub-real estate-euro', 'financial')
    expect(set.mock.calls[0][0]).toContain('!real estate › euro')
    await pick(wrapper, 'usage-asset-public equity', 'usage')
    expect(set.mock.calls[1][0]).toContain('public equity › etf')
  })

  it('type d’actif partagé : aucun des deux boutons allumé', async () => {
    const before = usageSubtypes.value
    usageSubtypes.value = ['real estate › residence', '!real estate › euro']
    const wrapper = render()
    await nextTick()
    expect(side(wrapper, 'usage-sub-real estate-euro')).toBe('financial')
    expect(side(wrapper, 'usage-asset-real estate')).toBeNull()
    usageSubtypes.value = before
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
