// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ChartCard from '../src/components/charts/ChartCard.vue'
import { i18n } from '../src/i18n/index.js'
import { assetPoints, assetPricesError, forgetAssetPrices, loadAssetPrices } from '../src/lib/assetPrices.js'
import { ASSET_IDS, DEFAULT_ASSETS, assetLines, assetQuantity, chartAssets, chartAssetsSetting } from '../src/lib/chartAssets.js'
import wealthByCurrency, { currencyOption, currencyScales, nameOffsets } from '../src/lib/charts/flowCurrency.js'
import { ASSET_LINES } from '../src/lib/palette.js'
import { privacyMode } from '../src/lib/privacy.js'

const plain = (text) => text.replace(/[\u00a0\u202f]/g, ' ')
const MONTHS = [{ key: '2026-01', iso: '2026-01-31' }, { key: '2026-02', iso: '2026-02-28' }, { key: '2026-03', iso: '2026-03-31' }]
const WEALTH = [100_000, 110_000, 130_000]
const GOLD = [['2026-01-30', 2000], ['2026-02-27', 2200], ['2026-03-31', 2600]]
const linesOf = (points, id = 'gold') => assetLines(MONTHS, WEALTH, [id], () => points)

// Faux serveur : l'or seulement ; les adresses demandées sont gardées
const asked = []
beforeEach(() => {
  asked.length = 0
  vi.stubGlobal('fetch', async (url) => {
    asked.push(String(url))
    const ids = new URL(url, 'http://site.test').searchParams.get('ids').split(',')
    return new Response(JSON.stringify({ currency: 'EUR', series: ids.map((id) => ({ id, points: id === 'gold' ? GOLD : [] })), error: '' }))
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  forgetAssetPrices()
  chartAssets.value = [...DEFAULT_ASSETS]
  privacyMode.value = false
})

describe('assetLines : ce que tout ton patrimoine permet d’acheter', () => {
  it('patrimoine ÷ dernier prix connu ce jour-là', () => {
    const [gold] = linesOf(GOLD)
    expect(gold.values).toEqual([50, 50, 50]) // l’or a monté autant que le patrimoine
    expect(gold).toMatchObject({ name: 'Or', first: 0, base: 50, color: ASSET_LINES.gold.color })
  })

  it('sans prix : pas de courbe ; prix trop vieux : pas de point (sauf Big Mac, deux éditions par an)', () => {
    expect(linesOf([])).toEqual([])
    expect(linesOf([['2025-11-01', 2000], ['2026-03-31', 2600]])[0].values).toEqual([null, null, 50])
    expect(linesOf([['2025-07-01', 5]], 'bigmac')[0].values).toEqual([20_000, 22_000, 26_000])
  })

  it('prix connu plus tard : la courbe part de la hauteur de la barre de ce mois-là', () => {
    const [late] = linesOf([['2026-02-27', 2200]])
    expect(late.values).toEqual([null, 50, expect.closeTo(130_000 / 2200)])
    const [eur, gold] = currencyScales([{ values: WEALTH }, late])
    expect(late.values[1] / gold.max).toBeCloseTo(WEALTH[1] / eur.max)
  })
})

describe('Patrimoine par devise, avec des actifs', () => {
  const eur = { code: 'EUR', color: '#1a73e8', values: WEALTH }
  it('une courbe par actif sur les barres atténuées, à la même hauteur le premier mois', () => {
    const gold = linesOf([['2026-01-31', 2000], ['2026-02-28', 1000], ['2026-03-31', 4000]])
    const option = currencyOption(MONTHS, [eur], 'EUR', 'min', gold)
    const line = option.series.find((serie) => serie.name === 'Or')
    expect(line).toMatchObject({ type: 'line', yAxisIndex: 1, data: [50, 110, 32.5] })
    expect(option.series[0].itemStyle.opacity).toBeLessThan(1)
    const height = (axis, value) => (value - axis.min) / (axis.max - axis.min)
    expect(height(option.yAxis[1], 50)).toBeCloseTo(height(option.yAxis[0], 100_000))
    expect(height(option.yAxis[1], 32.5)).toBeGreaterThan(0) // la courbe la plus basse tient dans les axes
    expect(option.yAxis[1].show).toBe(false)
    expect(option.legend.data).toEqual(['EUR']) // les courbes portent leur nom au bout
    const tooltip = plain(option.tooltip.formatter([{ dataIndex: 1 }]))
    expect(tooltip).toContain('110 onces (+120,0 %)')
    expect(currencyOption(MONTHS, [eur], 'EUR').series[0].itemStyle.opacity).toBe(1)
  })

  it('les noms au bout des courbes ne se recouvrent pas', () => {
    expect(nameOffsets([0.5, 0.9, 0.51], 100)).toEqual([14, 0, 0])
    expect(nameOffsets([], 100)).toEqual([])
  })

  it('quantités : décimales selon la taille, masquées par Privacy', () => {
    expect(plain(assetQuantity('bitcoin', 0.01234))).toBe('0,0123 BTC')
    expect(plain(assetQuantity('gold', 1))).toBe('1,00 once')
    expect(plain(assetQuantity('corn', 1389.4))).toBe('1 389 tonnes')
    privacyMode.value = true
    expect(assetQuantity('gold', 78)).not.toContain('78')
  })
})

describe('choix des actifs et lecture des prix', () => {
  it('au profil : null, bitcoin et or ; [] aucun ; inconnus écartés, ordre du site', async () => {
    await chartAssetsSetting.applyProfile({ chart_assets: null })
    expect(chartAssets.value).toEqual(['bitcoin', 'gold'])
    await chartAssetsSetting.applyProfile({ chart_assets: [] })
    expect(chartAssets.value).toEqual([])
    await chartAssetsSetting.applyProfile({ chart_assets: ['brent', 'wheat', 'corn'] })
    expect(chartAssets.value).toEqual(['corn', 'brent'])
    expect(Object.keys(ASSET_LINES)).toEqual(ASSET_IDS)
  })

  it('un prix lu n’est pas redemandé, sauf pour une période plus longue', async () => {
    await loadAssetPrices({ ids: ['gold'], currency: 'EUR', from: '2026-01-31' })
    await loadAssetPrices({ ids: ['gold'], currency: 'EUR', from: '2026-02-28' })
    expect(asked).toHaveLength(1)
    expect(assetPoints('EUR', 'gold')).toEqual(GOLD)
    expect(assetPoints('USD', 'gold')).toEqual([])
    await loadAssetPrices({ ids: ['gold'], currency: 'EUR', from: '2025-01-31' })
    expect(asked).toHaveLength(2)
  })

  it('serveur en erreur : le message, et le graphique garde ses devises', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ code: 'invalid_asset', error: 'x' }), { status: 400 }))
    await loadAssetPrices({ ids: ['gold'], currency: 'EUR', from: '2026-01-31' })
    expect(assetPricesError.value).toBe('Actif inconnu.')
  })

  it('dans le cadre : les prix sont demandés, la courbe et la ligne du bas arrivent, l’actif sans prix est nommé', async () => {
    const columns = ['Date', 'EUR', 'USD']
    const rows = MONTHS.map(({ iso }, m) => ({ Date: iso, EUR: WEALTH[m], USD: WEALTH[m] * 1.1 }))
    const data = { name: 'history', columns, types: { Date: 'date', EUR: 'amount', USD: 'amount' }, currencies_available: ['EUR', 'USD'], rows, synced_at: '2026-04-01T10:00:00Z' }
    const card = mount(ChartCard, { props: { spec: wealthByCurrency, data }, global: { plugins: [i18n], stubs: { RouterLink: true, BaseChart: true } } })
    await flushPromises()
    expect(asked[0]).toBe('/api/benchmarks/assets/?ids=bitcoin%2Cgold&currency=EUR&from=2026-01-31')
    const recap = plain(card.get('[data-testid=chart-recap]').text())
    expect(recap).toContain('50,0 onces → 50,0 onces')
    expect(recap).toContain('+30,0 %') // en euros
    expect(card.text()).toContain('Pas encore de cours pour : Bitcoin.')
    expect(card.get('[data-testid=asset-gold]').attributes('aria-pressed')).toBe('true')
    expect(card.get('[data-testid=asset-corn]').text()).toBe('Maïs')
    card.unmount()
  })
})
