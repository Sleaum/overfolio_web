// Graphique de la page Scenarios : la valeur du portefeuille dans les trois scénarios (pessimiste en rouge, central
// en bleu épais, optimiste en bleu nuit), du départ à la date de l'objectif, avec l'objectif en losange (couleur du
// texte).

import { axisLabelStyle, baseOption, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisAmountFormatter, formatAmount } from '../format.js'
import { BLUE, NAVY, NEGATIVE, GOAL } from '../palette.js'

export const SCENARIO_STYLE = {
  pessimistic: { color: NEGATIVE, width: 2 },
  central: { color: BLUE, width: 3 },
  optimistic: { color: NAVY, width: 2 },
}

/**
 * labels : une étiquette par point (départ, puis fin de chaque année) ; titles : le titre de l'infobulle de chaque point ;
 * runs : [{ key, name, values }] (mêmes points) ; goal : { index, amount, name } | null.
 */
export function scenariosOption(labels, titles, runs, goal) {
  const max = Math.max(...runs.flatMap((run) => run.values), goal?.amount ?? 0)
  return {
    ...baseOption(),
    grid: { left: 4, right: 32, top: 44, bottom: 8, containLabel: true },
    legend: legendTop([...runs.map((run) => run.name), ...(goal ? [goal.name] : [])], { line: true }),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { width: 1 } },
      formatter: (params) => {
        const index = [].concat(params)[0]?.dataIndex
        if (index === undefined || titles[index] === undefined) return ''
        const rows = [...runs]
          .reverse()
          .map((run) => ({ color: SCENARIO_STYLE[run.key].color, label: run.name, value: formatAmount(run.values[index]), strong: run.key === 'central' }))
        if (goal && goal.index === index) rows.push({ color: GOAL, label: goal.name, value: formatAmount(goal.amount), strong: false })
        return tooltipHtml(titles[index], rows)
      },
    }),
    xAxis: {
      type: 'category',
      data: labels,
      boundaryGap: false,
      axisTick: { show: false },
      axisLabel: { ...axisLabelStyle, hideOverlap: true },
    },
    yAxis: valueAxis(axisAmountFormatter(max)),
    series: [
      ...runs.map((run) => ({
        name: run.name,
        type: 'line',
        data: run.values.map((value) => Math.round(value)),
        symbol: 'circle',
        symbolSize: 6,
        showSymbol: false,
        lineStyle: { width: SCENARIO_STYLE[run.key].width, color: SCENARIO_STYLE[run.key].color },
        itemStyle: { color: SCENARIO_STYLE[run.key].color },
        z: run.key === 'central' ? 5 : 4,
      })),
      ...(goal
        ? [
            {
              name: goal.name,
              type: 'scatter',
              data: labels.map((_, i) => (i === goal.index ? goal.amount : null)),
              symbol: 'diamond',
              symbolSize: 14,
              itemStyle: { color: GOAL },
              z: 6,
            },
          ]
        : []),
    ],
  }
}
