// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ChartCard from '../src/components/charts/ChartCard.vue'
import { i18n } from '../src/i18n/index.js'
import { historyCleanTable } from './fixtures/index.js'
import { FLOW_CHARTS } from '../src/lib/charts/index.js'
import { singleCurrency } from '../src/lib/charts/flowCurrency.js'
import { chartAssets } from '../src/lib/chartAssets.js'
import { chartCurrencies } from '../src/lib/currencies.js'
import { displayCurrency } from '../src/lib/displayCurrency.js'

// Prix des actifs (AssetPicker) : le serveur ne répond pas ici
vi.stubGlobal('fetch', async () => new Response('{}', { status: 503 }))

const byCurrency = FLOW_CHARTS.find((spec) => spec.slug === 'wealth-by-currency')

afterEach(() => {
  chartCurrencies.value = []
  chartAssets.value = []
  displayCurrency.value = 'EUR'
})

describe('ordre de Flow', () => {
  it('« Patrimoine et tendance » d’abord, « Patrimoine par devise » juste après', () => {
    const slugs = FLOW_CHARTS.map((spec) => spec.slug)
    expect(slugs[0]).toBe('wealth-trend')
    expect(slugs[1]).toBe('wealth-by-currency')
  })
})

describe('« Patrimoine par devise » : une phrase à la place du graphique avec une seule devise', () => {
  it('sans choix : toutes les devises connues, affiché', () => {
    expect(singleCurrency()).toBe(false)
    expect(byCurrency.replacedBy()).toBe('')
  })

  it('une seule devise, celle d’affichage : son cadre reste, avec le choix des devises et des actifs', () => {
    chartCurrencies.value = ['EUR']
    chartAssets.value = []
    expect(singleCurrency()).toBe(true)
    expect(byCurrency.replacedBy()).toContain('deuxième devise')
    // Colonnes ajoutées par le serveur, comme dans la vraie réponse
    const history = historyCleanTable()
    const data = { ...history, columns: [...history.columns, 'EUR', 'USD'], types: { ...history.types, EUR: 'amount', USD: 'amount' }, computed_columns: ['EUR', 'USD'], currencies_available: ['EUR', 'USD', 'CHF'], rows: history.rows.map((row) => ({ ...row, EUR: 1000, USD: 1160 })) }
    const card = mount(ChartCard, { props: { spec: byCurrency, data }, global: { plugins: [i18n], stubs: { RouterLink: true, BaseChart: true } } })
    expect(card.get('[data-testid=chart-replaced]').text()).toContain('deuxième devise')
    expect(card.find('[data-testid=currency-picker] [data-testid=currency-USD]').exists()).toBe(true)
    expect(card.find('[data-testid=asset-gold]').exists()).toBe(true)
    expect(card.find('[data-testid=chart-view]').exists()).toBe(false)
  })

  it('une seule devise et un actif : il ne répète rien, affiché', () => {
    chartCurrencies.value = ['EUR']
    chartAssets.value = ['gold']
    expect(byCurrency.replacedBy()).toBe('')
  })

  it('une devise cochée autre que celle d’affichage : deux devises, affiché', () => {
    chartCurrencies.value = ['THB']
    expect(singleCurrency()).toBe(false)
  })
})
