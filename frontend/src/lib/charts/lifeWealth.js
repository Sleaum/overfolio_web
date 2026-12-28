// Plan > Your plan, « Ton patrimoine financier, année par année » : en haut le patrimoine (scénario central et, en
// pointillés, les marchés mauvais de Monte Carlo) sur ses phases ; en bas, ce qui entre et ce qui sort chaque année :
// versements au-dessus de zéro ; en dessous, ce que tu prends sur ton patrimoine et ce que ta pension paie. Les
// repères ①②③④ se déplacent sur la piste au-dessus (components/plan/PlanMarkers.vue), alignée sur les mêmes marges.
// Données : projectTotals() de lib/target.js.

import { baseOption, categoryAxis, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisAmountFormatter, formatAmount } from '../format.js'
import { BLUE, CONTEXT, NEGATIVE, NEGATIVE_2, PENSION, chartInk } from '../palette.js'
import { t } from '../../i18n/index.js'

/** Marges gauche et droite des grilles (px), reprises par la piste des repères et par « D'où vient ton argent ». */
export const CHART_SIDES = { left: 64, right: 24 }
/** Bords d'une grille ; sans quoi ECharts la rétrécit de quelques pixels pour ses libellés, et les années se décalent. */
export const CHART_GRID = { ...CHART_SIDES, outerBoundsMode: 'none' }

export const MARKER_SIGNS = ['①', '②', '③', '④']

const PHASE_COLORS = { saving: BLUE, pause: CONTEXT, capital: NEGATIVE_2, withdrawals: NEGATIVE_2, retirement: PENSION }

/** Libellés de l'axe des années : l'année et, dessous, ton âge si ton année de naissance est connue. */
export const yearLabel = (birthYear) => (year) => (birthYear ? `${year}\n${t('lifePlan.age', { age: Number(year) - birthYear })}` : String(year))

/** Traits verticaux aux années des repères ; `labels` : avec leur numéro en tête. */
export function markerLines(markers, ink, { labels = true } = {}) {
  return {
    symbol: 'none',
    silent: true,
    animation: false,
    lineStyle: { color: ink.ink2, type: 'dashed', width: 1 },
    label: { show: labels, position: 'end', formatter: (p) => p.name, color: ink.ink2 },
    data: markers.map((marker) => ({ xAxis: String(marker.year), name: MARKER_SIGNS[marker.n - 1] })),
  }
}

/**
 * `path` : projectTotals() ; `bad` : les marchés mauvais, un montant par année (ou null) ; `phases` : lifePhases ;
 * `axis` : les années de l'axe (axisYears), plus longues que `path` après le décès ;
 * `markers` : [{ n, year }] ; `birthYear` : pour les âges ; `exhausted` : année où l'argent manque (ou null).
 */
export function lifeWealthOption({ path, axis = path.map((point) => point.year), bad = null, phases = [], markers = [], birthYear = null, exhausted = null }, ink = chartInk()) {
  const names = {
    wealth: t('lifePlan.series.wealth'),
    bad: t('lifePlan.series.bad'),
    contributions: t('lifePlan.series.contributions'),
    withdrawals: t('lifePlan.series.withdrawals'),
    pension: t('lifePlan.series.pension'),
  }
  const years = axis.map(String)
  const ageOf = (year) => t('lifePlan.age', { age: Number(year) - birthYear })
  const top = Math.max(...path.map((point) => point.total), 1)
  const flow = Math.max(...path.map((point) => Math.max(point.contribution, point.withdrawal + point.pension)), 1)
  const xAxis = (gridIndex, labels) => ({
    ...categoryAxis(years, { gridIndex }),
    axisLabel: { show: labels, formatter: yearLabel(birthYear) },
  })
  const bar = (name, color, data) => ({ name, type: 'bar', xAxisIndex: 1, yAxisIndex: 1, stack: 'flow', barMaxWidth: 18, itemStyle: { color }, data })

  return {
    ...baseOption(),
    grid: [
      { ...CHART_GRID, top: 24, height: 260 },
      { ...CHART_GRID, top: 336, height: 100 },
    ],
    title: [{ text: t('lifePlan.flowsTitle'), left: 0, top: 304, textStyle: { fontSize: 13, color: ink.ink2 } }],
    legend: { bottom: 0, itemWidth: 14, itemGap: 10, data: [names.wealth, ...(bad ? [names.bad] : []), names.contributions, names.withdrawals, names.pension] },
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    tooltip: tooltipBox({
      trigger: 'axis',
      formatter: (params) => {
        const i = params[0]?.dataIndex ?? 0
        const point = path[i]
        if (!point) return tooltipHtml(birthYear ? `${axis[i]} · ${ageOf(axis[i])}` : String(axis[i]), []) // après le décès
        return tooltipHtml(birthYear ? `${point.year} · ${ageOf(point.year)}` : String(point.year), [
          { color: BLUE, label: names.wealth, value: formatAmount(point.total), strong: true },
          ...(bad ? [{ label: names.bad, value: formatAmount(bad[i]) }] : []),
          ...(point.contribution > 0 ? [{ color: BLUE, label: names.contributions, value: formatAmount(point.contribution), gap: true }] : []),
          ...(point.need > 0
            ? [
                { label: t('lifePlan.tooltip.need'), value: formatAmount(point.need), gap: true },
                { color: PENSION, label: names.pension, value: formatAmount(point.pension), indent: true },
                { color: NEGATIVE, label: names.withdrawals, value: formatAmount(point.withdrawal), indent: true },
              ]
            : []),
        ])
      },
    }),
    xAxis: [xAxis(0, false), xAxis(1, true)],
    yAxis: [valueAxis(axisAmountFormatter(top), { gridIndex: 0, min: 0 }), valueAxis(axisAmountFormatter(flow), { gridIndex: 1, splitNumber: 2 })],
    series: [
      {
        name: names.wealth,
        type: 'line',
        showSymbol: false,
        lineStyle: { color: BLUE, width: 2.5 },
        itemStyle: { color: BLUE },
        data: path.map((point) => point.total),
        markArea: {
          silent: true,
          label: { position: 'insideTop', color: ink.ink2, fontSize: 11 },
          data: phases.map((phase) => [
            {
              xAxis: String(phase.from),
              // Trop étroite pour son nom : la couleur seule
              name: (phase.to - phase.from + 1) / years.length > 0.09 ? t(`lifePlan.phases.${phase.key}`) : '',
              itemStyle: { color: PHASE_COLORS[phase.key], opacity: 0.08 },
            },
            // Jusqu'au début de la phase suivante : les bandes se touchent
            { xAxis: String(Math.min(phase.to + 1, path[path.length - 1].year)) },
          ]),
        },
        markLine: markerLines(markers, ink),
        markPoint: exhausted
          ? {
              silent: true,
              symbol: 'circle',
              symbolSize: 10,
              itemStyle: { color: NEGATIVE },
              label: { position: 'top', color: ink.ink2, fontWeight: 600, formatter: () => t('lifePlan.exhausted', { year: exhausted }) },
              data: [{ coord: [String(exhausted), path.find((point) => point.year === exhausted)?.total ?? 0] }],
            }
          : undefined,
      },
      ...(bad
        ? [{ name: names.bad, type: 'line', showSymbol: false, lineStyle: { color: BLUE, width: 1.5, type: 'dashed', opacity: 0.7 }, itemStyle: { color: BLUE, opacity: 0.7 }, data: bad }]
        : []),
      { ...bar(names.contributions, BLUE, path.map((point) => point.contribution || null)), markLine: markerLines(markers, ink, { labels: false }) },
      bar(names.withdrawals, NEGATIVE, path.map((point) => (point.withdrawal ? -point.withdrawal : null))),
      bar(names.pension, PENSION, path.map((point) => (point.pension ? -point.pension : null))),
    ],
  }
}
