// Graphiques de Models > FIRE (views/ModelsFirePage.vue), en monnaie d'aujourd'hui :
// - trajectoire : ton patrimoine financier année par année avec ton épargne et le rendement réel (courbe bleue), et
//   les paliers Lean, FIRE et Fat en lignes horizontales pointillées (firePath, firePlan de lib/fire.js) ;
// - taux d'épargne : les années jusqu'à l'indépendance selon la part de tes revenus que tu épargnes (savingsRateCurve),
//   avec ton point (taux d'épargne de l'onglet budget).

import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisAmountFormatter, axisPercent, formatAmount, formatDecimal, percent } from '../format.js'
import { BLUE, CONTEXT, NAVY, chartInk } from '../palette.js'
import { t } from '../../i18n/index.js'

const LEVEL_STYLE = { lean: { color: CONTEXT, type: [4, 4] }, fire: { color: NAVY, type: 'dashed' }, fat: { color: CONTEXT, type: [2, 6] } }

/** `path` : [{ year, value }] ; `levels` : [{ key, target }] (Lean, FIRE, Fat). */
export function firePathOption(path, levels, ink = chartInk()) {
  const max = Math.max(...path.map((point) => point.value), ...levels.map((level) => level.target), 1)
  const name = t('firePage.path.wealth')
  return {
    ...baseOption(),
    grid: { left: 8, right: 96, top: 40, bottom: 8, containLabel: true }, // à droite : noms des paliers
    legend: legendTop([name], { line: true }),
    tooltip: tooltipBox({
      trigger: 'axis',
      formatter: (params) => {
        const point = path[params[0]?.dataIndex ?? 0]
        return tooltipHtml(String(point.year), [
          { color: BLUE, label: name, value: formatAmount(point.value), strong: true },
          ...levels.map((level) => ({ label: t(`firePage.levels.${level.key}.name`), value: formatAmount(level.target) })),
        ])
      },
    }),
    xAxis: categoryAxis(path.map((point) => String(point.year)), { boundaryGap: false }),
    yAxis: valueAxis(axisAmountFormatter(max), { max: Math.ceil((max * 1.05) / 1000) * 1000 }),
    series: [
      {
        name,
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 2.5, color: BLUE },
        itemStyle: { color: BLUE },
        areaStyle: { color: BLUE, opacity: 0.08 },
        data: path.map((point) => point.value),
        markLine: {
          silent: true,
          symbol: 'none',
          data: levels.map((level) => ({
            yAxis: level.target,
            lineStyle: { color: LEVEL_STYLE[level.key].color, type: LEVEL_STYLE[level.key].type, width: level.key === 'fire' ? 2 : 1 },
            label: { position: 'end', formatter: t(`firePage.levels.${level.key}.name`), color: ink.ink2, fontSize: 12 },
          })),
        },
      },
    ],
    textStyle: { color: ink.ink2 },
  }
}

/** `curve` : [{ rate, years }] ; `mine` : { rate, years } (ton taux d'épargne) ou null. */
export function savingsCurveOption(curve, mine, ink = chartInk()) {
  const points = curve.filter((point) => point.years !== null)
  const max = Math.max(...points.map((point) => point.years), mine?.years ?? 0, 1)
  const name = t('firePage.savings.years')
  const mineName = t('firePage.savings.you')
  return {
    ...baseOption(),
    grid: { left: 8, right: 16, top: 40, bottom: 28, containLabel: true },
    legend: legendTop(mine ? [name, mineName] : [name], { line: true }),
    tooltip: tooltipBox({
      trigger: 'item',
      formatter: (param) => {
        const [rate, years] = param.value
        return tooltipHtml(t('firePage.savings.rateLabel', { rate: percent(rate / 100) }), [
          { label: name, value: t('firePage.years', { years: formatDecimal(years) }) },
        ])
      },
    }),
    xAxis: {
      type: 'value',
      min: 0,
      max: 80,
      name: t('firePage.savings.axis'),
      nameLocation: 'middle',
      nameGap: 26,
      axisLabel: { formatter: axisPercent },
      splitLine: { show: false },
    },
    yAxis: valueAxis((value) => t('firePage.yearsShort', { years: value }), { max: Math.ceil(max / 5) * 5 }),
    series: [
      {
        name,
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 2.5, color: BLUE },
        itemStyle: { color: BLUE },
        data: points.map((point) => [point.rate * 100, point.years]),
      },
      ...(mine
        ? [
            {
              name: mineName,
              type: 'scatter',
              symbolSize: 14,
              itemStyle: { color: NAVY, borderColor: ink.surface, borderWidth: 2 },
              data: [[mine.rate * 100, mine.years]],
              z: 3,
            },
          ]
        : []),
    ],
    textStyle: { color: ink.ink2 },
  }
}
