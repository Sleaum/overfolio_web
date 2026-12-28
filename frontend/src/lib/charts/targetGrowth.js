// Graphique « D'où vient ton argent » de Plan > Your plan : ton patrimoine total chaque année,
// d'aujourd'hui à la fin du plan, en barres empilées : ce que tu as aujourd'hui (gris), tes versements cumulés (bleu)
// et les intérêts composés cumulés (bleu nuit) au-dessus de zéro ; les retraits cumulés (rouge) en dessous, s'il y en
// a. La ligne « capital restant » est le total de l'année ; les traits ①②③④, les repères du graphique du dessus,
// dont l'axe a les mêmes années et les mêmes marges : une année est au même endroit sur les deux.
// Données : projectTotals() de lib/target.js.

import { baseOption, categoryAxis, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisAmountFormatter, formatAmount } from '../format.js'
import { BLUE, CONTEXT, NAVY, NEGATIVE, chartInk } from '../palette.js'
import { t } from '../../i18n/index.js'
import { CHART_GRID, markerLines, yearLabel } from './lifeWealth.js'

/**
 * `path` : [{ year, total, contributions, interest }] (projectTotals) ; `today` : patrimoine d'aujourd'hui ;
 * `axis` : années de l'axe (axisYears), vides après le décès ; `birthYear` : pour les âges.
 */
export function targetGrowthOption(path, today, ink = chartInk(), { markers = [], axis = path.map((p) => p.year), birthYear = null } = {}) {
  const names = {
    today: t('targetPage.growth.today'),
    contributions: t('targetPage.growth.contributions'),
    interest: t('targetPage.growth.interest'),
    withdrawals: t('targetPage.growth.withdrawals'),
    left: t('targetPage.growth.left'),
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
    grid: { ...CHART_GRID, top: 28, bottom: 116 }, // en haut, les numéros des repères ; en bas, la légende, sur plusieurs lignes au téléphone
    legend: { bottom: 0, itemWidth: 14, itemGap: 10, data: [names.today, names.contributions, names.interest, ...(hasWithdrawals ? [names.withdrawals] : []), names.left] },
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const i = params[0]?.dataIndex ?? 0
        const p = path[i]
        const title = yearLabel(birthYear)(axis[i]).replace('\n', ' · ')
        if (!p) return tooltipHtml(title, []) // après le décès
        return tooltipHtml(title, [
          { label: t('targetPage.growth.total'), value: formatAmount(p.total), strong: true },
          { color: CONTEXT, label: names.today, value: formatAmount(today) },
          { color: BLUE, label: names.contributions, value: formatAmount(p.contributions) },
          { color: NAVY, label: names.interest, value: formatAmount(p.interest) },
          ...(hasWithdrawals ? [{ color: NEGATIVE, label: names.withdrawals, value: `−${formatAmount(p.withdrawals)}` }] : []),
        ])
      },
    }),
    xAxis: { ...categoryAxis(axis.map(String)), axisLabel: { formatter: yearLabel(birthYear) } },
    yAxis: valueAxis(axisAmountFormatter(max)),
    series: [
      bar(names.today, CONTEXT, path.map(() => today)),
      bar(names.contributions, BLUE, path.map((p) => p.contributions)),
      // Intérêts négatifs (rendement < 0) : sous la barre, toujours empilés
      bar(names.interest, NAVY, path.map((p) => p.interest)),
      // Retraits cumulés : sous zéro (barres négatives empilées à part)
      ...(hasWithdrawals ? [bar(names.withdrawals, NEGATIVE, path.map((p) => -p.withdrawals))] : []),
      {
        name: names.left,
        type: 'line',
        showSymbol: false,
        lineStyle: { color: ink.ink, width: 2 },
        itemStyle: { color: ink.ink },
        data: path.map((p) => p.total),
        markLine: markerLines(markers, ink),
      },
    ],
    textStyle: { ...baseOption().textStyle, color: ink.ink2 },
  }
}
