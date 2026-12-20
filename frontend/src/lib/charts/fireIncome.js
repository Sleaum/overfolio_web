// Models > FIRE, « Ce que tes revenus couvrent déjà » : tes revenus des 12 derniers mois, mois par mois (barres), et
// tes dépenses d'un mois en ligne pointillée (incomeCoverage de lib/fireIncome.js).

import { baseOption, categoryAxis, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisAmountFormatter, formatAmount, formatMonthKey, formatMonthKeyTiny } from '../format.js'
import { BLUE, NAVY, chartInk } from '../palette.js'
import { t } from '../../i18n/index.js'

/** `coverage` : résultat de incomeCoverage. */
export function fireIncomeOption(coverage, ink = chartInk()) {
  const max = Math.max(coverage.monthlyExpenses, ...coverage.months.map((month) => month.total), 1)
  // Haut de l'axe : un chiffre rond au-dessus de la ligne des dépenses (elle reste visible)
  const step = 10 ** Math.floor(Math.log10(max)) / 2
  const top = Math.ceil((max * 1.05) / step) * step
  return {
    ...baseOption(),
    grid: { left: 4, right: 12, top: 28, bottom: 4, containLabel: true },
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const month = coverage.months[[].concat(params)[0]?.dataIndex ?? 0]
        return tooltipHtml(formatMonthKey(month.key), [
          { color: BLUE, label: t('fireIncome.chart.income'), value: formatAmount(month.total), strong: true },
          { color: NAVY, label: t('fireIncome.chart.expenses'), value: formatAmount(coverage.monthlyExpenses) },
        ])
      },
    }),
    xAxis: categoryAxis(coverage.months.map((month) => formatMonthKeyTiny(month.key))),
    yAxis: valueAxis(axisAmountFormatter(max), { max: top }),
    series: [
      {
        name: t('fireIncome.chart.income'),
        type: 'bar',
        barMaxWidth: 28,
        itemStyle: { color: BLUE, borderRadius: [4, 4, 0, 0] },
        data: coverage.months.map((month) => month.total || null),
        markLine: {
          silent: true,
          symbol: 'none',
          data: [{ yAxis: coverage.monthlyExpenses }],
          lineStyle: { color: NAVY, type: 'dashed', width: 2 },
          label: { position: 'insideEndTop', formatter: t('fireIncome.chart.expenses'), color: ink.ink2, fontSize: 12 },
        },
      },
    ],
    textStyle: { color: ink.ink2 },
  }
}
