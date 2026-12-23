import { afterEach, describe, expect, it } from 'vitest'
import { BENCHMARK_IDS } from '../src/lib/benchmarks.js'
import { comparisonChart } from '../src/lib/charts/returns.js'
import {
  ASSET_DEFAULTS,
  ASSET_ORDER,
  ASSET_SWATCHES,
  BENCHMARK_COLOR,
  BENCHMARK_DASHES,
  CONTEXT,
  NEGATIVE,
  NEGATIVE_2,
  REDS,
  SENSE_HUES,
  assetColorChoices,
  assignAssetColors,
} from '../src/lib/palette.js'

// Couleurs du sens (baisse, second montant négatif) : le rouge et l'orange, vifs et clairs, et les nuances de rouge
const SENSE = new Set([NEGATIVE, NEGATIVE_2, ...REDS, ...ASSET_SWATCHES.filter((s) => SENSE_HUES.has(s.hue)).map((s) => s.color)])

afterEach(() => {
  assetColorChoices.value = {}
})

describe('les couleurs du sens ne servent plus aux types d’actifs', () => {
  it('aucun type habituel ne prend d’office le rouge ou l’orange', () => {
    for (const type of ASSET_ORDER) expect(SENSE.has(ASSET_DEFAULTS[type]), type).toBe(false)
    expect(ASSET_DEFAULTS['real estate']).not.toBe(NEGATIVE_2)
    expect(ASSET_DEFAULTS.depreciating).not.toBe(NEGATIVE)
  })

  it('les types habituels gardent des couleurs toutes différentes, prises dans les teintes proposées', () => {
    const colors = ASSET_ORDER.map((type) => ASSET_DEFAULTS[type])
    expect(new Set(colors).size).toBe(colors.length)
    const swatches = new Set(ASSET_SWATCHES.map((s) => s.color))
    for (const color of colors) expect(swatches.has(color)).toBe(true)
  })

  it('un type inconnu ne reçoit jamais le rouge ni l’orange', () => {
    const unknown = Array.from({ length: 12 }, (_, i) => `type ${String(i).padStart(2, '0')}`)
    const { colors, overflow } = assignAssetColors([...ASSET_ORDER, ...unknown])
    for (const name of unknown) expect(SENSE.has(colors.get(name).color), name).toBe(false)
    // Teintes libres : 20 proposées, moins 4 du sens, moins 8 habituelles ; les autres vont en « Autres »
    expect(overflow).toHaveLength(4)
    for (const name of overflow) expect(colors.get(name).color).toBe(CONTEXT)
  })

  it('une couleur déjà choisie reste, même rouge ou orange', () => {
    assetColorChoices.value = { 'real estate': NEGATIVE_2, depreciating: NEGATIVE }
    const { colors } = assignAssetColors(['real estate', 'depreciating', 'fiat'])
    expect(colors.get('real estate').color).toBe(NEGATIVE_2)
    expect(colors.get('depreciating').color).toBe(NEGATIVE)
    expect(colors.get('fiat').color).toBe(ASSET_DEFAULTS.fiat)
  })
})

describe('ETF de comparaison en gris, en pointillés', () => {
  it('chaque ETF a son tracé, tous différents', () => {
    expect(BENCHMARK_COLOR).toBe(CONTEXT)
    const dashes = BENCHMARK_IDS.map((id) => JSON.stringify(BENCHMARK_DASHES[id]))
    expect(dashes.every(Boolean)).toBe(true)
    expect(new Set(dashes).size).toBe(BENCHMARK_IDS.length)
  })

  it('le graphique trace ta performance en bleu plein et les ETF en gris, chacun avec son tracé', () => {
    const series = [
      { iso: '2026-01-31', growth: 0 },
      { iso: '2026-02-28', growth: 0.02 },
    ]
    const lines = ['msciWorld', 'sp500'].map((id) => ({ id, name: id, color: BENCHMARK_COLOR, dash: BENCHMARK_DASHES[id], values: [0, 0.01] }))
    const { option } = comparisonChart({ series }, lines)
    const [you, world, sp] = option.series
    expect(you.lineStyle.type).toBe('solid')
    expect(SENSE.has(you.lineStyle.color)).toBe(false)
    expect(world.lineStyle).toMatchObject({ color: CONTEXT, type: BENCHMARK_DASHES.msciWorld })
    expect(sp.lineStyle).toMatchObject({ color: CONTEXT, type: BENCHMARK_DASHES.sp500 })
    // La légende dessine le trait de chaque courbe (pas un carré de couleur : les ETF sont tous gris)
    expect(option.legend.icon).toBeUndefined()
  })

  it('sans aucun cours : ta courbe seule, le graphique reste', () => {
    const { option, table } = comparisonChart({ series: [{ iso: '2026-01-31', growth: 0 }, { iso: '2026-02-28', growth: 0.02 }] }, [])
    expect(option.series).toHaveLength(1)
    expect(option.series[0].data[1][1]).toBe(2)
    expect(table.columns).toHaveLength(2)
  })
})
