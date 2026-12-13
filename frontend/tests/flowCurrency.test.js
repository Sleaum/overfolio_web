import { describe, expect, it } from 'vitest'
import { currencyOption, currencyScales } from '../src/lib/charts/flowCurrency.js'

const series = [
  { code: 'EUR', color: '#000000', values: [100_000, 110_000, 130_000] },
  { code: 'THB', color: '#111111', values: [3_800_000, 4_400_000, 4_600_000] },
]

describe('Patrimoine par devise : une échelle par devise', () => {
  it('le premier mois est à la même hauteur dans toutes les devises, et tout tient dans les axes', () => {
    const scales = currencyScales(series)
    const heights = series.map((serie, i) => serie.values[0] / scales[i].max)
    expect(heights[0]).toBeCloseTo(heights[1])
    series.forEach((serie, i) => expect(Math.max(...serie.values)).toBeLessThanOrEqual(scales[i].max + 1e-6))
    // Premier axe sur un nombre rond : 100 000 × 1,3 (l'euro monte le plus) = 130 000 -> 150 000, graduations de 30 000
    expect(scales[0].max).toBe(150_000)
  })

  it('base : le premier montant positif ; une devise sans montant garde une échelle à elle', () => {
    const scales = currencyScales([{ values: [0, 50, 60] }, { values: [0, 0, 0] }])
    expect(scales[0].base).toBe(50)
    expect(scales[1]).toEqual({ base: 0, min: 0, max: 1 })
  })

  it('un axe par devise, qui part de 0 ; seul celui de la devise principale est affiché', () => {
    const months = [{ key: '2026-01' }, { key: '2026-02' }, { key: '2026-03' }]
    const option = currencyOption(months, series, 'THB')
    expect(option.yAxis).toHaveLength(2)
    expect(option.yAxis.map((axis) => axis.min)).toEqual([0, 0])
    expect(option.yAxis.map((axis) => axis.show)).toEqual([false, true])
    expect(option.series.map((serie) => serie.yAxisIndex)).toEqual([0, 1])
    // L'axe affiché finit sur un nombre rond : 3 800 000 × 1,3 = 4 940 000 -> 5 000 000
    expect(option.yAxis[1].max).toBe(5_000_000)
    // Devise principale absente : la première
    expect(currencyOption(months, series, 'USD').yAxis.map((axis) => axis.show)).toEqual([true, false])
  })

  it('depuis le minimum : axe aux bornes rondes juste sous le plus bas montant, premier mois toujours à même hauteur', () => {
    const scales = currencyScales(series, 0, 'min')
    // Plus bas rapporté au premier mois : 1 (le premier mois lui-même) ; plus haut : 1,3 (l'euro)
    const [eur, thb] = scales
    expect(eur.min).toBeGreaterThan(0)
    expect(eur.min).toBeLessThan(100_000)
    expect(eur.max).toBeGreaterThanOrEqual(130_000)
    const step = (eur.max - eur.min) / 5
    expect(eur.min % step).toBe(0) // bornes rondes : 96 000 à 136 000, graduations de 8 000
    // Mêmes rapports pour le baht : même hauteur au premier mois, mêmes écarts relatifs
    const height = (scale, value) => (value - scale.min) / (scale.max - scale.min)
    expect(height(eur, 100_000)).toBeCloseTo(height(thb, 3_800_000))
    series.forEach((serie, i) => {
      expect(Math.min(...serie.values)).toBeGreaterThan(scales[i].min) // la barre la plus basse reste visible
      expect(Math.max(...serie.values)).toBeLessThanOrEqual(scales[i].max + 1e-6)
    })
    // La barre la plus basse garde au moins une demi-graduation
    expect(100_000 - eur.min).toBeGreaterThanOrEqual(step / 2 - 1e-6)
  })

  it('depuis le minimum : une baisse sous le premier mois descend l’axe ; l’option suit le choix', () => {
    const down = [
      { code: 'EUR', color: '#000000', values: [100_000, 80_000, 120_000] },
      { code: 'USD', color: '#111111', values: [110_000, 90_000, 125_000] },
    ]
    const [eur] = currencyScales(down, 0, 'min')
    expect(eur.min).toBeLessThan(80_000)
    const months = [{ key: '2026-01' }, { key: '2026-02' }, { key: '2026-03' }]
    const option = currencyOption(months, down, 'EUR', 'min')
    expect(option.yAxis[0].min).toBe(eur.min)
    expect(option.yAxis[0].interval).toBeCloseTo((eur.max - eur.min) / 5)
    expect(currencyOption(months, down, 'EUR').yAxis[0].min).toBe(0) // par défaut : depuis 0
  })
})
