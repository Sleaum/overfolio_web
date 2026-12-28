// @vitest-environment happy-dom
// Flow, « Évolution par type d'actif » : un seul graphique, des types et sous-types à ajouter ou à retirer.
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import AssetLinePicker from '../src/components/charts/AssetLinePicker.vue'
import { i18n } from '../src/i18n/index.js'
import { buildChart } from '../src/lib/amounts.js'
import { assetLines, chosenLines, setChosenLines } from '../src/lib/assetLines.js'
import { FLOW_CHARTS } from '../src/lib/charts/index.js'
import { assetPanels, assetsPanelsOption, panelsHeight } from '../src/lib/charts/flowAssets.js'
import { historyAssetMonthly } from '../src/lib/charts/flowData.js'
import { historyCleanTable } from './fixtures/index.js'

const spec = FLOW_CHARTS.find((chart) => chart.slug === 'assets-over-time')
const row = (Date, Asset, Sub, amount) => ({ Date, Asset, 'Sub Asset': Sub, Instrument: `${Asset} ${Sub}`, 'Assets Master Currency': amount })
const table = (extra = []) => ({
  columns: ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Assets Master Currency'],
  rows: ['2026-01-31', '2026-02-28']
    .flatMap((date, i) => [
      row(date, 'crypto', 'bitcoin', 100 + i),
      row(date, 'crypto', 'ether', 50),
      row(date, 'fiat', 'euro', 200),
      row(date, 'real estate', 'property', 1000),
      row(date, 'real estate', 'euro', -400),
    ])
    .concat(extra),
})
const names = (model) => model.option.series.map((serie) => serie.name)
afterEach(() => setChosenLines(null))

describe('Évolution par type d’actif : un seul graphique', () => {
  it('au départ, une courbe par type, sur la même échelle', () => {
    const model = spec.build(table())
    expect(names(model).sort()).toEqual(['Crypto', 'Fiat', 'Real estate'])
    expect(Array.isArray(model.option.yAxis)).toBe(false)
    expect(model.table.columns).toHaveLength(5) // mois, trois types, total
  })

  it('ajoute un sous-type, en tirets, dans une autre couleur que son type ; le total reste celui de tous les actifs', () => {
    setChosenLines(['crypto', 'crypto|bitcoin'])
    const model = spec.build(table())
    expect(names(model)).toEqual(['Crypto', 'Bitcoin'])
    const [type, sub] = model.option.series
    expect(sub.data).toEqual([100, 101])
    expect(sub.lineStyle.type).not.toBe('solid')
    expect(sub.lineStyle.color).not.toBe(type.lineStyle.color)
    expect(model.option.tooltip.formatter([{ dataIndex: 0 }])).toContain('950')
  })

  it('un prêt est retiré du plus gros sous-type : les sous-types redonnent leur type', () => {
    const { lines } = assetLines(table())
    const estate = lines.filter((line) => line.type === 'Real estate')
    expect(estate.map((line) => [line.key, line.values])).toEqual([
      ['real estate', [600, 600]],
      ['real estate|property', [600, 600]],
    ])
  })

  it('deux sous-types de même nom : le type entre parenthèses', () => {
    const labels = assetLines(table([row('2026-02-28', 'exotic', 'euro', 5)])).lines.map((line) => line.label)
    expect(labels).toEqual(expect.arrayContaining(['Euro (Fiat)', 'Euro (Exotic)']))
  })

  it('un choix absent de la feuille : tous les types ; sans colonne Sub Asset : les types seuls', () => {
    setChosenLines(['inconnu'])
    expect(names(spec.build(table()))).toHaveLength(3)
    expect(buildChart(spec, historyCleanTable()).lines.every((line) => !line.sub)).toBe(true)
  })
})

describe('AssetLinePicker', () => {
  const render = () => mount(AssetLinePicker, { props: { lines: assetLines(table()).lines }, global: { plugins: [i18n] } })

  it('ajoute, retire, garde la dernière courbe et revient à tous les types', async () => {
    const wrapper = render()
    await wrapper.find('[data-testid="line-add"]').setValue('crypto|ether')
    expect(chosenLines.value).toContain('crypto|ether')
    for (const key of ['crypto', 'fiat', 'real estate']) await wrapper.find(`[data-testid="line-${key}"]`).trigger('click')
    expect(chosenLines.value).toEqual(['crypto|ether'])
    expect(wrapper.find('[data-testid="line-crypto|ether"]').attributes('disabled')).toBeDefined()
    await wrapper.find('[data-testid="line-reset"]').trigger('click')
    expect(chosenLines.value).toBeNull()
    expect(wrapper.findAll('button')).toHaveLength(3)
  })

  it('une courbe absente de la période reste choisie', async () => {
    setChosenLines(['crypto', 'fiat', 'commodity'])
    await render().find('[data-testid="line-fiat"]').trigger('click')
    expect(chosenLines.value).toEqual(['crypto', 'commodity'])
  })
})

describe('petits graphiques (Tes crédits)', () => {
  it('un par série, chacun à sa propre échelle, du plus gros au plus petit', () => {
    const model = historyAssetMonthly(historyCleanTable())
    const { grid, yAxis, series } = assetsPanelsOption(model)
    expect(grid.length).toBe(series.length)
    expect(yAxis.length).toBe(series.length)
    const last = series.map((serie) => serie.data.at(-1))
    expect(last).toEqual([...last].sort((a, b) => b - a))
    expect(panelsHeight(assetPanels(model).length)).toBeGreaterThan(0)
  })
})
