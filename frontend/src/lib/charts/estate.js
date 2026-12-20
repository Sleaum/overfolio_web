// Graphiques de Models > Estate (views/ModelsEstatePage.vue), montants dans la devise d'affichage :
// - droits selon le nombre d'enfants : la même succession avec 1 à 5 enfants (taxByChildren de lib/estate.js), droits
//   en barres (le nombre de tes enfants plus foncé) et taux réel en courbe grise, sur un second axe.

import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisAmountFormatter, axisPercent, formatAmount, percent } from '../format.js'
import { BLUE, CONTEXT, NAVY, chartInk } from '../palette.js'
import { t } from '../../i18n/index.js'

/** `rows` : [{ count, tax, rate, perChild }] (montants déjà dans la devise d'affichage) ; `mine` : ton nombre d'enfants. */
export function estateChildrenOption(rows, mine, ink = chartInk()) {
  const taxName = t('estatePage.children.tax')
  const rateName = t('estatePage.children.rate')
  const max = Math.max(...rows.map((row) => row.tax ?? 0), 1)
  const maxRate = Math.max(...rows.map((row) => row.rate ?? 0), 0.01)
  return {
    ...baseOption(),
    grid: { left: 8, right: 8, top: 40, bottom: 8, containLabel: true },
    legend: legendTop([taxName, rateName]),
    tooltip: tooltipBox({
      trigger: 'axis',
      formatter: (params) => {
        const row = rows[params[0]?.dataIndex ?? 0]
        return tooltipHtml(t('estatePage.children.count', { count: row.count }, row.count), [
          { color: BLUE, label: taxName, value: formatAmount(row.tax ?? 0), strong: true },
          { color: CONTEXT, label: rateName, value: percent(row.rate ?? 0) },
          { label: t('estatePage.children.perChild'), value: formatAmount(row.perChild ?? 0) },
        ])
      },
    }),
    xAxis: categoryAxis(rows.map((row) => t('estatePage.children.count', { count: row.count }, row.count))),
    yAxis: [
      valueAxis(axisAmountFormatter(max), { min: 0 }),
      valueAxis(axisPercent, { min: 0, max: Math.min(100, Math.ceil(maxRate * 20) * 5), splitLine: { show: false } }),
    ],
    series: [
      {
        name: taxName,
        type: 'bar',
        barMaxWidth: 48,
        itemStyle: { color: BLUE, borderRadius: [4, 4, 0, 0] },
        data: rows.map((row) => ({ value: row.tax ?? 0, itemStyle: { color: row.count === mine ? NAVY : BLUE } })),
      },
      {
        name: rateName,
        type: 'line',
        yAxisIndex: 1,
        symbolSize: 7,
        lineStyle: { width: 2, color: CONTEXT },
        itemStyle: { color: CONTEXT, borderColor: ink.surface, borderWidth: 2 },
        data: rows.map((row) => (row.rate === null ? null : row.rate * 100)),
      },
    ],
    textStyle: { color: ink.ink2 },
  }
}
