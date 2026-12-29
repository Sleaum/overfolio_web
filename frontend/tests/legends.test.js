// @vitest-environment happy-dom
// Explore > Allocation > Legends : lignes en commun, mouvements, sociétés partagées (lib/legends.js) et page.
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { i18n } from '../src/i18n/index.js'
import { inCommon, isSame, mostShared, moves, nextFiling, topShare, yourLines } from '../src/lib/legends.js'
import ExploreLayout from '../src/views/ExploreLayout.vue'
import AllocationLegendsPage from '../src/views/AllocationLegendsPage.vue'

const position = (id, name, tickers, share, move = 'same', change = 0) => ({ id, name, tickers, share, value: share * 1e9, move, change })
const ALPHABET = position('A', 'Alphabet', ['GOOGL', 'GOOG'], 0.6, 'cut', -0.2)
const VISA = position('V', 'Visa', ['V'], 0.4, 'add', 2.5)
const line = (names, ticker = '', value = 100) => ({ names, ticker, value })

describe('lignes en commun', () => {
  it('ticker américain, même au nom différent', () => {
    expect(isSame(line(['Mon titre'], 'NASDAQ:GOOG'), ALPHABET)).toBe(true)
    expect(isSame(line(['GOOGL'], 'GOOGL'), ALPHABET)).toBe(true)
  })
  it('cotation européenne reconnue par le nom, sans confondre un symbole étranger', () => {
    expect(isSame(line(['Alphabet Inc. Class A'], 'ETR:ABEA'), ALPHABET)).toBe(true)
    expect(isSame(line(['Autre société'], 'EPA:V'), VISA)).toBe(false)
    expect(isSame(line(['Autre société'], 'V'), VISA)).toBe(false)
    expect(isSame(line(['Visage SA']), VISA)).toBe(false)
  })
  it('poids chez lui et chez toi, dettes et lignes vides écartées', () => {
    const portfolio = {
      columns: ['Asset', 'Instrument', 'Ticker', 'Assets Master Currency', 'Liabilities Master Currency'],
      rows: [
        { Asset: 'public equity', Instrument: 'Alphabet', Ticker: 'NASDAQ:GOOGL', 'Assets Master Currency': 100, 'Liabilities Master Currency': null },
        { Asset: 'public equity', Instrument: 'Fonds Monde', Ticker: 'EPA:MONDE', 'Assets Master Currency': 300, 'Liabilities Master Currency': null },
        { Asset: 'fiat', Instrument: 'Prêt', Ticker: '', 'Assets Master Currency': null, 'Liabilities Master Currency': -50 },
      ],
    }
    const result = inCommon({ positions: [ALPHABET, VISA] }, yourLines(portfolio))
    expect(result.positions.map((item) => item.name)).toEqual(['Alphabet'])
    expect([result.theirs, result.yours]).toEqual([0.6, 0.25])
  })
})

describe('mouvements et sociétés partagées', () => {
  it('nouvelles lignes, ventes, puis variations de plus de 1 %', () => {
    const investor = { positions: [ALPHABET, VISA, position('N', 'Neuve', [], 0.01, 'new', null), position('P', 'Presque', [], 0.2, 'add', 0.004)], sold: [{ id: 'S', name: 'Sortie', share: 0.1 }] }
    expect(moves(investor).list.map((item) => item.name)).toEqual(['Neuve', 'Sortie', 'Visa', 'Alphabet'])
    expect(moves(investor, 3).more).toBe(1)
    expect(topShare({ positions: Array.from({ length: 12 }, (_, i) => position(String(i), 'x', [], 1 / 12)) })).toBeCloseTo(10 / 12)
  })
  it('au moins deux détenteurs, les plus partagées d’abord', () => {
    const shared = mostShared([{ key: 'a', positions: [VISA, ALPHABET] }, { key: 'b', positions: [ALPHABET] }])
    expect(shared.map((entry) => [entry.position.name, entry.holders])).toEqual([['Alphabet', ['a', 'b']]])
  })
  it('prochaines déclarations : 45 jours après le trimestre, jamais un week-end', () => {
    expect(nextFiling('2026-09-30')).toBe('2027-02-15')
    expect(nextFiling('2026-12-31')).toBe('2027-05-17')
    expect(nextFiling('2026-03-31')).toBe('2026-08-14')
  })
})

describe('page Legends', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('onglets, investisseur choisi et note de l’API', async () => {
    const investor = (key, name, positions) => ({ key, name, firm: 'Firme', url: 'https://example.com', period: '2026-09-30', filed: '2026-11-16', previous: '2026-06-30', total: 1e9, positions, sold: [] })
    const body = { investors: [investor('a', 'Ada Un', [ALPHABET, VISA]), investor('b', 'Bob Deux', [VISA])], updated: null, error: 'legends_unreachable' }
    vi.stubGlobal('fetch', vi.fn(async (url) => new Response(JSON.stringify(String(url).includes('/api/legends/') ? body : { columns: ['Asset', 'Instrument', 'Assets Master Currency'], rows: [{ Asset: 'public equity', Instrument: 'Alphabet', 'Assets Master Currency': 100 }] }), { headers: { 'Content-Type': 'application/json' } })))
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/explore/legends', component: AllocationLegendsPage }, { path: '/:all(.*)', component: { template: '<p />' } }] })
    await router.push('/explore/legends')
    const wrapper = mount(ExploreLayout, { global: { plugins: [router, i18n] } })
    await flushPromises()
    expect(wrapper.findAll('[data-testid="page-tabs"] a').map((tab) => tab.attributes('href'))).toEqual(['/explore/classic', '/explore/legends', '/explore/compare'])
    expect(wrapper.find('aside [aria-current="page"]').text()).toBe('Allocation')
    expect(wrapper.text()).toContain('n’ont pas pu être relues')
    expect(wrapper.find('#titre-investisseur').text()).toContain('Ada Un')
    expect(wrapper.text()).toContain('Actions × 3,5')
    expect(wrapper.find('[data-testid="legends-common"]').text()).toContain('En commun avec toi : 1 société')
    await wrapper.findAll('button').find((button) => button.text().includes('Bob Deux')).trigger('click')
    expect(wrapper.find('#titre-investisseur').text()).toContain('Bob Deux')
    expect(wrapper.find('[data-testid="legends-common"]').text()).toContain('Rien en commun avec toi')
  })
})
