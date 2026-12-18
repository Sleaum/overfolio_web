// Graphique de la page Macro factors : l'éventail d'une variable simulée (inflation, croissance ou taux à 10 ans),
// année par année : médiane, fourchettes 25-75 % et 10-90 %, et sa valeur de 2025 au départ.

import { axisLabelStyle, baseOption, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, percent } from '../format.js'
import { BLUE, withAlpha } from '../palette.js'

const OUTER = withAlpha(BLUE, 0.14)
const INNER = withAlpha(BLUE, 0.3)

/** points : [{ label, values: [p10, p25, p50, p75, p90] }] (fractions) ; names : { median, range50, range80 }. */
export function factorFanOption(points, names) {
  const pct = (x) => Math.round(x * 10000) / 100
  const col = (k) => points.map((point) => pct(point.values[k]))
  const diff = (a, b) => points.map((point) => pct(point.values[b] - point.values[a]))
  const low = Math.min(0, ...col(0))
  const band = (name, data, color) => ({
    name,
    type: 'line',
    stack: 'fan',
    stackStrategy: 'all', // valeurs négatives possibles (inflation, croissance) : empiler quand même
    data,
    symbol: 'none',
    lineStyle: { width: 0 },
    areaStyle: { color, opacity: 1 },
    itemStyle: { color },
    silent: true,
    tooltip: { show: false },
  })
  return {
    ...baseOption(),
    grid: { left: 4, right: 24, top: 44, bottom: 8, containLabel: true },
    legend: legendTop([names.median, names.range50, names.range80]),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { width: 1 } },
      formatter: (params) => {
        const point = points[[].concat(params)[0]?.dataIndex]
        if (!point) return ''
        const [p10, p25, p50, p75, p90] = point.values
        return tooltipHtml(point.title ?? point.label, [
          { label: percent(0.9), value: percent(p90), strong: false },
          { label: percent(0.75), value: percent(p75), strong: false },
          { color: BLUE, label: names.median, value: percent(p50), strong: true },
          { label: percent(0.25), value: percent(p25), strong: false },
          { label: percent(0.1), value: percent(p10), strong: false },
        ])
      },
    }),
    xAxis: {
      type: 'category',
      data: points.map((point) => point.label),
      boundaryGap: false,
      axisTick: { show: false },
      axisLabel: { ...axisLabelStyle, hideOverlap: true },
    },
    yAxis: valueAxis(axisPercent, { min: Math.floor(low) }),
    series: [
      { ...band('base', col(0), 'transparent'), legendHoverLink: false },
      band(names.range80, diff(0, 1), OUTER),
      band(names.range50, diff(1, 2), INNER),
      band(names.range50, diff(2, 3), INNER),
      band(names.range80, diff(3, 4), OUTER),
      {
        name: names.median,
        type: 'line',
        data: col(2),
        symbol: 'none',
        lineStyle: { width: 2.5, color: BLUE },
        itemStyle: { color: BLUE },
        z: 5,
      },
    ],
  }
}
