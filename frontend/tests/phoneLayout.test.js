import { describe, expect, it } from 'vitest'
import { allCharts } from '../src/lib/charts/index.js'
import { PANELS, PHONE_WIDTH, forWidth } from '../src/lib/phoneLayout.js'

const PHONE = 360

const lineChart = (extra = {}) => ({
  legend: { data: ['a', 'b'], top: 0, left: 0, icon: 'roundRect' },
  grid: { left: 4, right: 8, top: 40, bottom: 8, containLabel: true },
  xAxis: { type: 'category', data: ['x', 'y'] },
  yAxis: { type: 'value' },
  series: [{ type: 'line', data: [1, 2] }],
  ...extra,
})

describe('graphiques sur un écran large', () => {
  it('rendus tels quels, sans la clé de mise en page des petits graphiques', () => {
    const option = { ...lineChart(), [PANELS]: { title: 30, panel: 130, gap: 34 } }
    const { option: out, height } = forWidth(option, 300, 900)
    expect(out[PANELS]).toBeUndefined()
    expect(out.legend).toEqual(option.legend)
    expect(height).toBe(300)
  })

  it('ne touchent pas à une option vide', () => {
    expect(forWidth({}, 200, PHONE).option).toEqual({})
  })
})

describe('graphiques sur téléphone (moins de 560 px)', () => {
  it('passent la légende du haut sous le graphique, sur une ligne qui défile', () => {
    const { option } = forWidth(lineChart(), 300, PHONE)
    expect(option.legend).toMatchObject({ type: 'scroll', bottom: 0 })
    expect(option.legend.top).toBeUndefined()
    expect(option.grid.top).toBe(16)
    expect(option.grid.bottom).toBe(8 + 28)
  })

  it('posent la légende au-dessus du curseur de zoom', () => {
    const { option } = forWidth(lineChart({ dataZoom: [{ type: 'slider' }], grid: { top: 40, bottom: 44 } }), 300, PHONE)
    expect(option.legend.bottom).toBe(36)
    expect(option.grid.bottom).toBe(44 + 28)
  })

  it('empilent les petits graphiques sur une colonne', () => {
    const option = {
      [PANELS]: { title: 30, panel: 130, gap: 34 },
      title: [{ text: 'a', left: '0%', top: 0 }, { text: 'b', left: '53%', top: 0 }, { text: 'c', left: '0%', top: 194 }],
      grid: [0, 1, 2].map(() => ({ left: '0%', width: '47%', top: 30, height: 130 })),
      series: [],
    }
    const { option: out, height } = forWidth(option, 388, PHONE)
    expect(out.grid.map((grid) => [grid.left, grid.width, grid.top])).toEqual([['0%', '100%', 30], ['0%', '100%', 224], ['0%', '100%', 418]])
    expect(out.title.map((title) => title.top)).toEqual([0, 194, 388])
    expect(height).toBe(3 * 194)
    expect(out[PANELS]).toBeUndefined()
  })

  it('couchent les barres d’un graphique qui le demande, et le grandissent', () => {
    const option = {
      grid: { top: 40, bottom: 8 },
      xAxis: { type: 'category', data: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] },
      yAxis: { type: 'value' },
      series: [{ type: 'bar', data: [{ value: 1, itemStyle: { borderRadius: [3, 3, 0, 0] } }, { value: -1, itemStyle: { borderRadius: [0, 0, 3, 3] } }, null] }],
    }
    const { option: out, height } = forWidth(option, 300, PHONE, { horizontal: true, rowHeight: 76 })
    expect(out.xAxis.type).toBe('value')
    expect(out.yAxis).toMatchObject({ type: 'category', inverse: true })
    expect(out.series[0].data[0].itemStyle.borderRadius).toEqual([0, 3, 3, 0])
    expect(out.series[0].data[1].itemStyle.borderRadius).toEqual([3, 0, 0, 3])
    expect(height).toBe(8 * 76 + 96)
    // Sans la demande, les barres restent verticales
    expect(forWidth(option, 300, PHONE).option.xAxis.type).toBe('category')
  })

  it('ramènent une grille de taille fixe (triangle) à la largeur de l’écran', () => {
    const { option, height } = forWidth({ grid: { top: 30, bottom: 30, left: 'center', width: 720, height: 420 }, series: [] }, 480, PHONE)
    expect(option.grid.width).toBe(PHONE - 16)
    expect(option.grid.height).toBe(Math.round((420 * (PHONE - 16)) / 720))
    expect(height).toBe(480 - (420 - option.grid.height))
  })

  it('resserrent un diagramme de flux', () => {
    const { option } = forWidth({ series: [{ type: 'sankey', right: 130, label: { fontSize: 13 } }] }, 480, PHONE)
    expect(option.series[0]).toMatchObject({ right: 92, label: { fontSize: 11, overflow: 'truncate' } })
  })

  it('retirent le filet de séparation des barres trop fines', () => {
    const months = Array.from({ length: 48 }, (_, i) => `m${i}`)
    const option = { xAxis: { type: 'category', data: months }, yAxis: { type: 'value' }, series: [{ type: 'bar', stack: 'total', itemStyle: { color: 'a', borderWidth: 2 }, data: [] }] }
    expect(forWidth(option, 300, PHONE).option.series[0].itemStyle.borderWidth).toBe(0)
    expect(forWidth({ ...option, xAxis: { type: 'category', data: months.slice(0, 6) } }, 300, PHONE).option.series[0].itemStyle.borderWidth).toBe(2)
  })

  it('seule la carte de chaleur des corrélations garde une largeur minimale', () => {
    expect(PHONE_WIDTH).toBe(560)
    const wide = allCharts().filter((spec) => spec.minWidth)
    expect(wide.map((spec) => spec.slug)).toEqual(['correlation'])
  })
})
