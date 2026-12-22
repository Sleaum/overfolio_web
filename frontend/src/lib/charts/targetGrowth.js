// Graphique « année / montant » de Projection > Compound : ton patrimoine total chaque année,
// d'aujourd'hui à l'année visée, en barres empilées : ce que tu as aujourd'hui (gris), tes versements cumulés (bleu)
// et les intérêts composés cumulés (bleu nuit) au-dessus de zéro ; les retraits cumulés (rouge) en dessous, s'il y en
// a. Total de l'année = la somme des quatre. Données : projectTotals() de lib/target.js.

import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisAmountFormatter, formatAmount } from '../format.js'
import { BLUE, CONTEXT, NAVY, NEGATIVE, chartInk } from '../palette.js'
import { t } from '../../i18n/index.js'

/** `path` : [{ year, total, contributions, interest }] (projectTotals) ; `today` : patrimoine d'aujourd'hui. */
export function targetGrowthOption(path, today, ink = chartInk()) {
  const names = {
    today: t('targetPage.growth.today'),
    contributions: t('targetPage.growth.contributions'),
    interest: t('targetPage.growth.interest'),
    withdrawals: t('targetPage.growth.withdrawals'),
  }
  const hasWithdrawals = path.some((p) => p.withdrawals > 0)
  const max = Math.max(...path.map((p) => p.total + p.withdrawals), 1)
  const bar = (name, color, values) => ({
    name,
    type: 'bar',
    stack: 'total',
    barMaxWidth: 36,
    itemStyle: { color },
    emphasis: { focus: 'series' },
    data: values,
  })
  return {
    ...baseOption(),
    grid: { left: 8, right: 16, top: 72, bottom: 8, containLabel: true }, // place pour la légende sur deux lignes (mobile)
    legend: legendTop([names.today, names.contributions, names.interest, ...(hasWithdrawals ? [names.withdrawals] : [])]),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const p = path[params[0]?.dataIndex ?? 0]
        return tooltipHtml(String(p.year), [
          { label: t('targetPage.growth.total'), value: formatAmount(p.total), strong: true },
          { color: CONTEXT, label: names.today, value: formatAmount(today) },
          { color: BLUE, label: names.contributions, value: formatAmount(p.contributions) },
          { color: NAVY, label: names.interest, value: formatAmount(p.interest) },
          ...(hasWithdrawals ? [{ color: NEGATIVE, label: names.withdrawals, value: `−${formatAmount(p.withdrawals)}` }] : []),
        ])
      },
    }),
    xAxis: categoryAxis(path.map((p) => String(p.year))),
    yAxis: valueAxis(axisAmountFormatter(max)),
    series: [
      bar(names.today, CONTEXT, path.map(() => today)),
      bar(names.contributions, BLUE, path.map((p) => p.contributions)),
      // Intérêts négatifs (rendement < 0) : sous la barre, toujours empilés
      bar(names.interest, NAVY, path.map((p) => p.interest)),
      // Retraits cumulés : sous zéro (barres négatives empilées à part)
      ...(hasWithdrawals ? [bar(names.withdrawals, NEGATIVE, path.map((p) => -p.withdrawals))] : []),
    ],
    textStyle: { color: ink.ink2 },
  }
}
