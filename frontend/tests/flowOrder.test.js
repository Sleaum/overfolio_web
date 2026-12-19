import { afterEach, describe, expect, it } from 'vitest'
import { FLOW_CHARTS } from '../src/lib/charts/index.js'
import { singleCurrency } from '../src/lib/charts/flowCurrency.js'
import { chartCurrencies } from '../src/lib/currencies.js'
import { displayCurrency } from '../src/lib/displayCurrency.js'

afterEach(() => {
  chartCurrencies.value = []
  displayCurrency.value = 'EUR'
})

describe('ordre de Flow', () => {
  it('« Patrimoine et tendance » d’abord, « Patrimoine par devise » en bas', () => {
    const slugs = FLOW_CHARTS.map((spec) => spec.slug)
    expect(slugs[0]).toBe('wealth-trend')
    expect(slugs.at(-1)).toBe('wealth-by-currency')
  })
})

describe('« Patrimoine par devise » seulement avec deux devises ou plus', () => {
  it('sans choix : toutes les devises connues, affiché', () => {
    expect(singleCurrency()).toBe(false)
  })

  it('une seule devise, celle d’affichage : pas affiché', () => {
    chartCurrencies.value = ['EUR']
    expect(singleCurrency()).toBe(true)
    expect(FLOW_CHARTS.find((spec) => spec.slug === 'wealth-by-currency').hidden()).toBe(true)
  })

  it('une devise cochée autre que celle d’affichage : deux devises, affiché', () => {
    chartCurrencies.value = ['THB']
    expect(singleCurrency()).toBe(false)
  })
})
