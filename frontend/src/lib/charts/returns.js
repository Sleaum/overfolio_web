// Graphiques de la page Performance (/charts/performance) : options ECharts et vues tableau, à partir de ce que calcule
// lib/returns.js (computeReturns). Couleurs : le bleu du site pour les hausses, le rouge des baisses (lib/palette.js).
//
// - wealthChart : patrimoine net et « investi » (patrimoine de départ + versements nets) ; l'écart est le gain ;
// - growthChart : performance cumulée (TWR) depuis le début de la période ;
// - drawdownChart : baisse depuis le dernier sommet de la performance cumulée ;
// - yearsChart : performance de chaque année civile (barres pâles : année incomplète) ;
// - monthsChart : performance de chaque mois, une case par mois et par année ;
// - comparisonChart : ta performance cumulée (TWR) face aux ETF de comparaison choisis (lib/benchmarks.js).

import { axisLabelStyle, baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis, zoomSlider } from '../chartTheme.js'
import { axisAmountFormatter, axisPercent, formatAmount, formatDateLong, formatMonthKey, formatMonthShort, formatMonthYear } from '../format.js'
import { isoToTimestamp } from '../dates.js'
import { BLUE, NAVY, NEGATIVE, PALE_BLUE, REDS, chartInk, textOn } from '../palette.js'
import { signedPercent2 } from '../snapshot.js'
import { t } from '../../i18n/index.js'

const PALE_RED = REDS[REDS.length - 1]
const pct = (fraction) => (fraction === null || fraction === undefined ? '–' : signedPercent2(fraction))
const timeAxis = () => ({
  type: 'time',
  axisTick: { show: false },
  splitLine: { show: false },
  axisLabel: { ...axisLabelStyle, hideOverlap: true, formatter: (value) => formatMonthYear(value) },
})

/** Mélange de deux couleurs "#rrggbb" : 0 = la première, 1 = la seconde. */
function mix(from, to, amount) {
  const channel = (hex, i) => parseInt(hex.slice(i, i + 2), 16)
  return `#${[1, 3, 5]
    .map((i) => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * amount).toString(16).padStart(2, '0'))
    .join('')}`
}

/* ---------- Patrimoine et investi ---------- */

export function wealthChart(result) {
  const { series } = result
  const zoom = series.length > 36
  const max = Math.max(...series.map((p) => Math.max(p.value, p.invested)))
  const WEALTH = t('charts.returns.wealth')
  const INVESTED = t('charts.returns.invested')
  return {
    option: {
      ...baseOption(),
      grid: { left: 4, right: 12, top: 40, bottom: zoom ? 44 : 8, containLabel: true },
      legend: legendTop([WEALTH, INVESTED], { line: true }),
      tooltip: tooltipBox({
        trigger: 'axis',
        formatter: (params) => {
          const point = series[[].concat(params)[0]?.dataIndex]
          if (!point) return ''
          return tooltipHtml(formatDateLong(point.iso), [
            { color: BLUE, label: WEALTH, value: formatAmount(point.value), strong: true },
            { color: NAVY, label: INVESTED, value: formatAmount(point.invested) },
            { label: t('charts.returns.gain'), value: formatAmount(point.value - point.invested) },
          ])
        },
      }),
      xAxis: timeAxis(),
      yAxis: valueAxis(axisAmountFormatter(max), { scale: true }),
      dataZoom: zoom ? [zoomSlider()] : undefined,
      series: [
        {
          name: WEALTH,
          type: 'line',
          data: series.map((p) => [isoToTimestamp(p.iso), Math.round(p.value)]),
          showSymbol: series.length <= 24,
          symbolSize: 5,
          lineStyle: { width: 2, color: BLUE },
          itemStyle: { color: BLUE },
          areaStyle: { color: BLUE, opacity: 0.08 },
        },
        {
          name: INVESTED,
          type: 'line',
          step: 'end',
          data: series.map((p) => [isoToTimestamp(p.iso), Math.round(p.invested)]),
          showSymbol: false,
          lineStyle: { width: 2, type: 'dashed', color: NAVY },
          itemStyle: { color: NAVY },
        },
      ],
    },
    table: {
      columns: [t('chart.date'), WEALTH, INVESTED, t('charts.returns.gain')],
      numeric: [false, true, true, true],
      rows: [...series].reverse().map((p) => [formatDateLong(p.iso), formatAmount(p.value), formatAmount(p.invested), formatAmount(p.value - p.invested)]),
    },
  }
}

/* ---------- Performance cumulée et perte depuis le sommet ---------- */

function percentLine(series, key, color, name, { area = false } = {}) {
  const values = series.map((p) => p[key] * 100)
  return {
    option: {
      ...baseOption(),
      grid: { left: 4, right: 12, top: 16, bottom: series.length > 36 ? 44 : 8, containLabel: true },
      tooltip: tooltipBox({
        trigger: 'axis',
        formatter: (params) => {
          const point = series[[].concat(params)[0]?.dataIndex]
          return point ? tooltipHtml(formatDateLong(point.iso), [{ color, label: name, value: pct(point[key]), strong: true }]) : ''
        },
      }),
      xAxis: timeAxis(),
      yAxis: valueAxis(axisPercent),
      dataZoom: series.length > 36 ? [zoomSlider()] : undefined,
      series: [
        {
          name,
          type: 'line',
          data: series.map((p, i) => [isoToTimestamp(p.iso), Number(values[i].toFixed(2))]),
          showSymbol: series.length <= 24,
          symbolSize: 5,
          lineStyle: { width: 2, color },
          itemStyle: { color },
          areaStyle: area ? { color, opacity: 0.15 } : undefined,
          markLine: {
            silent: true,
            symbol: 'none',
            label: { show: false },
            lineStyle: { color: chartInk().ink2, type: 'solid', width: 1 },
            data: [{ yAxis: 0 }],
          },
        },
      ],
    },
    table: {
      columns: [t('chart.date'), name],
      numeric: [false, true],
      rows: [...series].reverse().map((p) => [formatDateLong(p.iso), pct(p[key])]),
    },
  }
}

export const growthChart = (result) => percentLine(result.series, 'growth', BLUE, t('charts.returns.growth'))
export const drawdownChart = (result) => percentLine(result.series, 'drawdown', NEGATIVE, t('charts.returns.drawdown'), { area: true })

/* ---------- Années ---------- */

export function yearsChart(result) {
  const years = result.years
  const NAME = t('charts.returns.yearReturn')
  const colorOf = (year) => (year.rate < 0 ? (year.partial ? PALE_RED : NEGATIVE) : year.partial ? PALE_BLUE : BLUE)
  const label = (year) => `${year.year}${year.partial ? ' *' : ''}`
  return {
    option: {
      ...baseOption(),
      grid: { left: 4, right: 8, top: 28, bottom: 8, containLabel: true },
      tooltip: tooltipBox({
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params) => {
          const year = years[[].concat(params)[0]?.dataIndex]
          if (!year) return ''
          return tooltipHtml(label(year), [
            { color: colorOf(year), label: NAME, value: pct(year.rate), strong: true },
            { label: t('charts.returns.gain'), value: formatAmount(year.gain) },
            { label: t('charts.returns.flows'), value: formatAmount(year.flows) },
            { label: t('charts.returns.from'), value: formatDateLong(year.from) },
            { label: t('charts.returns.to'), value: formatDateLong(year.to) },
          ])
        },
      }),
      xAxis: categoryAxis(years.map(label)),
      yAxis: valueAxis(axisPercent),
      series: [
        {
          name: NAME,
          type: 'bar',
          barMaxWidth: 48,
          data: years.map((year) => ({
            value: year.rate === null ? null : Number((year.rate * 100).toFixed(2)),
            itemStyle: { color: colorOf(year), borderRadius: year.rate < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0] },
          })),
          label: {
            show: true,
            position: 'top',
            fontSize: 12,
            color: chartInk().ink,
            formatter: (p) => pct(years[p.dataIndex]?.rate),
          },
        },
      ],
    },
    table: {
      columns: [t('charts.returns.year'), NAME, t('charts.returns.gain'), t('charts.returns.flows')],
      numeric: [false, true, true, true],
      rows: [...years].reverse().map((year) => [label(year), pct(year.rate), formatAmount(year.gain), formatAmount(year.flows)]),
    },
    note: years.some((year) => year.partial) ? t('charts.returns.partialNote') : '',
  }
}

/* ---------- Mois ---------- */

export function monthsChart(result) {
  const steps = result.steps.filter((step) => step.rate !== null)
  const years = [...new Set(steps.map((step) => step.key.slice(0, 4)))].sort()
  const monthNames = Array.from({ length: 12 }, (_, m) => formatMonthShort(`2026-${String(m + 1).padStart(2, '0')}-01`))
  const extent = Math.max(0.02, ...steps.map((step) => Math.abs(step.rate)))
  const neutral = chartInk().grid
  // Mêmes couleurs que le visualMap (obligatoire pour une carte de chaleur) : neutre à 0, bleu ou rouge plein à ±extent
  const colorOf = (rate) => mix(neutral, rate < 0 ? NEGATIVE : BLUE, Math.min(Math.abs(rate) / extent, 1))
  const byKey = new Map(steps.map((step) => [step.key, step]))

  return {
    option: {
      ...baseOption(),
      grid: { left: 4, right: 8, top: 8, bottom: 8, containLabel: true },
      tooltip: tooltipBox({
        trigger: 'item',
        formatter: (p) => {
          const step = p?.data?.step
          if (!step) return ''
          return tooltipHtml(formatMonthKey(step.key), [
            { color: colorOf(step.rate), label: t('charts.returns.monthReturn'), value: pct(step.rate), strong: true },
            { label: t('charts.returns.gain'), value: formatAmount(step.gain) },
            { label: t('charts.returns.flows'), value: formatAmount(step.flows) },
            { label: t('charts.returns.from'), value: formatDateLong(step.from) },
            { label: t('charts.returns.to'), value: formatDateLong(step.to) },
          ])
        },
      }),
      visualMap: {
        show: false,
        dimension: 2,
        min: -extent * 100,
        max: extent * 100,
        inRange: { color: [NEGATIVE, neutral, BLUE] },
      },
      xAxis: categoryAxis(monthNames, { position: 'top', axisLine: { show: false }, splitArea: { show: false } }),
      yAxis: categoryAxis(years, { inverse: true, axisLine: { show: false } }),
      series: [
        {
          type: 'heatmap',
          data: steps.map((step) => {
            const color = colorOf(step.rate)
            return {
              value: [Number(step.key.slice(5, 7)) - 1, years.indexOf(step.key.slice(0, 4)), Number((step.rate * 100).toFixed(1))],
              step,
              itemStyle: { borderColor: chartInk().surface, borderWidth: 2, borderRadius: 4 },
              label: { color: textOn(color) },
            }
          }),
          label: { show: true, fontSize: 11, formatter: (p) => pct(p?.data?.step?.rate) },
          emphasis: { itemStyle: { borderColor: chartInk().ink, borderWidth: 1 } },
        },
      ],
    },
    height: Math.max(140, 44 + years.length * 40),
    table: {
      columns: [t('charts.returns.year'), ...monthNames],
      numeric: [false, ...monthNames.map(() => true)],
      rows: [...years].reverse().map((year) => [
        year,
        ...monthNames.map((_, m) => {
          const step = byKey.get(`${year}-${String(m + 1).padStart(2, '0')}`)
          return step ? pct(step.rate) : ''
        }),
      ]),
    },
  }
}

/* ---------- Ta performance face aux ETF de comparaison ---------- */

/**
 * `lines` : [{ id, name, color, dash, values: [fraction | null] }] (lib/benchmarks.js alignBenchmark), une valeur par
 * relevé de result.series. Ta performance cumulée (TWR) en bleu plein ; les ETF en gris, chacun avec son tracé
 * (BENCHMARK_COLOR, BENCHMARK_DASHES de lib/palette.js). La légende dessine le trait de chaque courbe (pointillés compris).
 */
export function comparisonChart(result, lines) {
  const { series } = result
  const YOU = t('charts.returns.you')
  const all = [{ id: 'you', name: YOU, color: BLUE, values: series.map((p) => p.growth) }, ...lines]
  const zoom = series.length > 36
  return {
    option: {
      ...baseOption(),
      grid: { left: 4, right: 12, top: 40, bottom: zoom ? 44 : 8, containLabel: true },
      // Légende : le trait de chaque courbe, tel qu'il est dessiné (ECharts reprend le style de la série, sans point)
      legend: { ...legendTop(all.map((line) => line.name), { line: true }), icon: undefined, itemWidth: 28, itemHeight: 10, itemStyle: { opacity: 0 } },
      tooltip: tooltipBox({
        trigger: 'axis',
        formatter: (params) => {
          const index = [].concat(params)[0]?.dataIndex
          const point = series[index]
          if (!point) return ''
          return tooltipHtml(
            formatDateLong(point.iso),
            all.map((line) => ({ color: line.color, label: line.name, value: pct(line.values[index]), strong: line.id === 'you' })),
          )
        },
      }),
      xAxis: timeAxis(),
      yAxis: valueAxis(axisPercent),
      dataZoom: zoom ? [zoomSlider()] : undefined,
      series: all.map((line, lineIndex) => ({
        name: line.name,
        type: 'line',
        data: series.map((p, i) => [isoToTimestamp(p.iso), line.values[i] === null ? null : Number((line.values[i] * 100).toFixed(2))]),
        connectNulls: false,
        showSymbol: series.length <= 24,
        symbolSize: 5,
        z: lineIndex === 0 ? 3 : 2,
        lineStyle: { width: lineIndex === 0 ? 2.5 : 1.75, color: line.color, type: lineIndex === 0 ? 'solid' : (line.dash ?? 'dashed') },
        itemStyle: { color: line.color },
        markLine:
          lineIndex === 0
            ? { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: chartInk().ink2, type: 'solid', width: 1 }, data: [{ yAxis: 0 }] }
            : undefined,
      })),
    },
    table: {
      columns: [t('chart.date'), ...all.map((line) => line.name)],
      numeric: [false, ...all.map(() => true)],
      rows: [...series.keys()].reverse().map((i) => [formatDateLong(series[i].iso), ...all.map((line) => pct(line.values[i]))]),
    },
  }
}
