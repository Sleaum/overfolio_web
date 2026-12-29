// @vitest-environment happy-dom
// Explore > Allocation > Compare : ton patrimoine face aux modèles (lib/models.js) et aux investisseurs (lib/legends.js).
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { i18n } from '../src/i18n/index.js'
import { companyRows, compareLegends, yourStocks } from '../src/lib/legends.js'
import { MODELS, familyRows } from '../src/lib/models.js'
import AllocationComparePage from '../src/views/AllocationComparePage.vue'

const row = (Asset, sub, Instrument, value) => ({ Asset, 'Sub Asset': sub, Instrument, Ticker: '', 'Assets Master Currency': value, 'Liabilities Master Currency': null })
const portfolio = {
  name: 'portfolio',
  columns: ['Asset', 'Sub Asset', 'Instrument', 'Ticker', 'Assets Master Currency', 'Liabilities Master Currency'],
  rows: [row('public equity', 'stock', 'Alpha', 100), row('public equity', 'stock', 'Inconnue', 300), row('public equity', 'ETF', 'Beta', 200), row('fiat', 'cash', 'Compte', 400)],
}
const position = (name, share) => ({ id: name, name, tickers: [], share, value: share * 1e9, move: 'same', change: 0 })
const investor = (key, name, ...positions) => ({ key, name, firm: 'Firme', url: 'https://example.com', period: '2026-09-30', filed: '2026-11-16', previous: null, total: 1e9, positions, sold: [] })
const ONE = investor('one', 'Ada Un', position('Beta', 0.9), position('Alpha', 0.1))
const TWO = investor('two', 'Bob Deux', position('Alpha', 0.6), position('Gamma', 0.4))

describe('calculs', () => {
  it('actions en direct : ni ETF, ni autres types', () => {
    const stocks = yourStocks(portfolio)
    expect(stocks.lines.map((line) => line.names[0])).toEqual(['Alpha', 'Inconnue'])
    expect([stocks.total, stocks.share]).toEqual([400, 0.4])
    expect(yourStocks(null).total).toBe(0)
  })
  it('part commune : la plus petite des deux parts, du plus proche au plus éloigné', () => {
    const result = compareLegends([ONE, TWO, investor('none', 'Cy Trois', position('Gamma', 1))], yourStocks(portfolio))
    expect(result.map((item) => [item.investor.key, item.overlap, item.count])).toEqual([['two', 0.25, 1], ['one', 0.1, 1], ['none', 0, 0]])
  })
  it('sociétés communes d’abord, puis ses plus grosses lignes', () => {
    expect(companyRows(ONE, yourStocks(portfolio)).map((item) => [item.label, item.yours, item.theirs])).toEqual([['Alpha', 0.25, 0.1], ['Beta', 0, 0.9]])
  })
  it('familles absentes des deux côtés omises', () => {
    const model = MODELS.find((item) => item.name === '60/40')
    expect(familyRows({ equity: 0.5, defensive: 0.4, crypto: 0.1 }, model)).toEqual([
      { key: 'equity', yours: 0.5, theirs: 0.6 },
      { key: 'defensive', yours: 0.4, theirs: 0.4 },
      { key: 'crypto', yours: 0.1, theirs: 0 },
    ])
  })
})

describe('page Compare', () => {
  afterEach(() => vi.unstubAllGlobals())
  async function render(table) {
    vi.stubGlobal('fetch', vi.fn(async (url) => new Response(JSON.stringify(String(url).includes('/api/legends/') ? { investors: [ONE, TWO], updated: null, error: '' } : table), { headers: { 'Content-Type': 'application/json' } })))
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:all(.*)', component: { template: '<p />' } }] })
    const wrapper = mount(AllocationComparePage, { global: { plugins: [router, i18n], stubs: { AssetRing: true } } })
    await flushPromises()
    return wrapper
  }
  it('modèles et investisseurs classés, détail de celui qui est choisi', async () => {
    const wrapper = await render(portfolio)
    const click = (text) => wrapper.findAll('button').find((button) => button.text().includes(text)).trigger('click')
    expect(wrapper.find('[data-testid="compare-model"]').text()).toContain('60/40')
    await click(`Voir les ${MODELS.length} portefeuilles`)
    await click('Dragon')
    expect(wrapper.find('[data-testid="compare-model"] h3').text()).toContain('Dragon')
    expect(wrapper.find('[data-testid="compare-legend"] h3').text()).toBe('Toi et Bob Deux')
    await click('Ada Un')
    expect(wrapper.find('[data-testid="compare-legend"]').text()).toContain('+15 pts')
  })
  it('sans action en direct', async () => {
    const wrapper = await render({ ...portfolio, rows: portfolio.rows.slice(2) })
    expect(wrapper.text()).toContain('Tu n’as pas d’action en direct')
  })
})
