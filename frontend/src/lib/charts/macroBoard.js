// Graphiques de la rubrique Macro (views/Macro*Page.vue) : un indicateur, une courbe par zone (couleur et tracé de
// lib/macroBoard.js, toujours les mêmes d'une page à l'autre), et sa version tableau (DataTableView).
// Valeurs en points de pourcentage (4.25 = 4,25 %).

import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, formatDecimal, formatDecimal2, percentPrecise } from '../format.js'
import { formatPoints, periodLabel, ZONE_COLORS, ZONE_DASHES } from '../macroBoard.js'
import { chartInk } from '../palette.js'

const asPercent = (value) => percentPrecise(value / 100)

// Unité des valeurs : un taux (« 4,25 % »), un écart en points (« +0,70 pt » : pente de la courbe, règle de Sahm) ou un
// indice centré sur 100 (« 100,94 » : indicateur avancé, confiance ; son axe ne part pas de 0)
const WRITERS = { percent: asPercent, points: formatPoints, index: formatDecimal2 }
const AXES = { percent: axisPercent, points: formatDecimal, index: formatDecimal }

/** Périodes de toutes les courbes, sans doublon, dans l'ordre. */
function periodsOf(lines) {
  return [...new Set(lines.flatMap((line) => line.points.map(([period]) => period)))].sort()
}

/**
 * Courbes d'un indicateur, une par zone. `lines` : [{ zone, name, points: [[période, valeur]] }] (zones sans valeur
 * déjà écartées) ; `freq` : 'M' | 'Q' | 'A' ; `zero` : trait à 0 (écart de taux : sous 0, courbe inversée) ;
 * `reference` : { value, label } : un repère en pointillés (cible d'inflation de 2 %), son nom au bout ;
 * `unit` : 'percent' (taux), 'points' (écart) ou 'index' (indice centré sur 100).
 */
export function zoneLinesOption(lines, { freq = 'M', zero = false, reference = null, unit = 'percent' } = {}, ink = chartInk()) {
  const write = WRITERS[unit]
  const periods = periodsOf(lines)
  const values = lines.map((line) => new Map(line.points))
  const all = lines.flatMap((line) => line.points.map(([, value]) => value))
  const low = Math.min(0, ...all)
  return {
    ...baseOption(),
    grid: { left: 4, right: 16, top: 44, bottom: 8, containLabel: true },
    // Légende : le trait de chaque zone avec son tracé (icône par défaut d'une courbe, sans le rond), comme Performance
    legend: { ...legendTop(lines.map((line) => line.name), { line: true }), icon: undefined, itemWidth: 28, itemHeight: 10, itemStyle: { opacity: 0 } },
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { width: 1 } },
      formatter: (params) => {
        const index = [].concat(params)[0]?.dataIndex
        const period = periods[index]
        if (!period) return ''
        const rows = lines
          .map((line, i) => ({ line, value: values[i].get(period) }))
          .filter(({ value }) => value !== undefined)
          .map(({ line, value }) => ({ color: ZONE_COLORS[line.zone], label: line.name, value: write(value), strong: false }))
        return tooltipHtml(periodLabel(period, freq), rows)
      },
    }),
    xAxis: categoryAxis(
      periods.map((period) => periodLabel(period, freq)),
      { boundaryGap: false },
    ),
    yAxis: valueAxis(AXES[unit], unit === 'index' ? { scale: true } : low < 0 ? { min: Math.floor(low) } : {}),
    series: lines.map((line, i) => ({
      name: line.name,
      type: 'line',
      showSymbol: false,
      connectNulls: true,
      data: periods.map((period) => values[i].get(period) ?? null),
      lineStyle: { width: 2, color: ZONE_COLORS[line.zone], type: ZONE_DASHES[line.zone] },
      itemStyle: { color: ZONE_COLORS[line.zone] },
      ...((zero || reference) && i === 0
        ? {
            markLine: {
              silent: true,
              symbol: 'none',
              data: [
                ...(zero ? [{ yAxis: 0, lineStyle: { color: ink.ink2, type: 'solid', width: 1 }, label: { show: false } }] : []),
                ...(reference
                  ? [{ yAxis: reference.value, lineStyle: { color: ink.ink2, type: 'dashed', width: 1 }, label: { show: true, position: 'insideEndTop', formatter: reference.label, color: ink.ink2, fontSize: 12 } }]
                  : []),
              ],
            },
          }
        : {}),
    })),
  }
}

/** Version tableau des mêmes courbes : la période la plus récente en premier. */
export function zoneLinesTable(lines, { freq = 'M', periodTitle, unit = 'percent' }) {
  const write = WRITERS[unit]
  const periods = periodsOf(lines).reverse()
  const values = lines.map((line) => new Map(line.points))
  return {
    columns: [periodTitle, ...lines.map((line) => line.name)],
    numeric: [false, ...lines.map(() => true)],
    rows: periods.map((period) => [
      periodLabel(period, freq),
      ...values.map((map) => (map.has(period) ? write(map.get(period)) : '–')),
    ]),
  }
}
