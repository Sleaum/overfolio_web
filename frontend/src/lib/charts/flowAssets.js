// Portfolio Flow 3 : montant de chaque type d'actif mois par mois, un petit graphique par type (sa propre échelle).
// Table `history`, colonnes Date, Asset et Assets Master Currency.

import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis, zoomSlider } from '../chartTheme.js'
import { axisAmountFormatter, formatAmount, formatMonthKey, formatMonthKeyTiny, percent } from '../format.js'
import { chartInk } from '../palette.js'
import { PANELS } from '../phoneLayout.js'
import { assetMonthlyNote, assetMonthlyTable, historyAssetMonthly, monthsSubtitle } from './flowData.js'
import { t, tList } from '../../i18n/index.js'

// Petits graphiques : un par type d'actif, chacun avec sa propre échelle, pour que l'immobilier n'écrase plus les
// autres types. Deux colonnes (une sur téléphone), du type le plus gros au dernier mois au plus petit.
const COLUMNS = 2
const PANEL = 130 // hauteur de la courbe d'un type
const TITLE = 30 // place du nom du type, au-dessus de sa courbe
const GAP = 34 // place des mois sous la courbe et espace avant le type suivant

/** Types à dessiner, du plus gros au dernier mois au plus petit ; un type toujours à 0 sur la période est laissé de côté. */
export function assetPanels(model) {
  const last = model.months.length - 1
  return model.series
    .map((serie, s) => ({ serie, values: model.values[s], last: model.values[s][last] ?? 0 }))
    .filter((panel) => panel.values.some((value) => value > 0))
    .sort((a, b) => b.last - a.last)
}

/** Hauteur du graphique pour `count` petits graphiques (sans curseur de zoom : un par graphique serait de trop). */
export const panelsHeight = (count) => Math.ceil(count / COLUMNS) * (TITLE + PANEL + GAP)

export function assetsPanelsOption(model) {
  const { months } = model
  const panels = assetPanels(model)
  const ink = chartInk()
  const labels = months.map((month) => formatMonthKeyTiny(month.key))
  const place = (i) => {
    const row = Math.floor(i / COLUMNS)
    const col = i % COLUMNS
    return { left: col === 0 ? '0%' : '53%', top: row * (TITLE + PANEL + GAP) }
  }

  return {
    ...baseOption(),
    // Sur téléphone, les petits graphiques s'empilent sur une colonne (lib/phoneLayout.js)
    [PANELS]: { title: TITLE, panel: PANEL, gap: GAP },
    title: panels.map((panel, i) => ({
      text: `${panel.serie.label} · ${formatAmount(panel.last)}`,
      left: place(i).left,
      top: place(i).top,
      textStyle: { fontSize: 13, fontWeight: 600, color: ink.ink },
    })),
    grid: panels.map((_, i) => ({
      left: place(i).left,
      width: '47%',
      top: place(i).top + TITLE,
      height: PANEL,
      containLabel: true,
    })),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { width: 1, type: 'solid' } },
      formatter: (params) => {
        const item = [].concat(params)[0]
        const panel = panels[item?.seriesIndex]
        const m = item?.dataIndex
        if (!panel || months[m] === undefined) return ''
        return tooltipHtml(formatMonthKey(months[m].key), [
          { color: panel.serie.color, label: panel.serie.label, value: formatAmount(panel.values[m]), strong: true },
          { label: t('charts.assets.shareOfTotal'), value: model.totals[m] > 0 ? percent(panel.values[m] / model.totals[m]) : '–' },
          { label: t('chart.total'), value: formatAmount(model.totals[m]) },
        ])
      },
    }),
    xAxis: panels.map((_, i) => categoryAxis(labels, { gridIndex: i, boundaryGap: false })),
    // Une échelle par type, depuis 0
    yAxis: panels.map((panel, i) =>
      valueAxis(axisAmountFormatter(Math.max(...panel.values)), { gridIndex: i, splitNumber: 2 }),
    ),
    series: panels.map((panel, i) => ({
      name: panel.serie.label,
      type: 'line',
      xAxisIndex: i,
      yAxisIndex: i,
      data: panel.values.map((value) => Math.round(value)),
      showSymbol: false,
      symbol: 'circle',
      symbolSize: 8,
      lineStyle: { width: 2, color: panel.serie.color },
      itemStyle: { color: panel.serie.color, borderColor: ink.surface, borderWidth: 2 }, // point cerclé du fond
      areaStyle: { color: panel.serie.color, opacity: 0.12 },
    })),
  }
}

/** Une courbe par série sur une même échelle (Envelopes : évolution par enveloppe, lib/charts/envelopes.js). */
export function assetsLinesOption(model) {
  const { months, series, values, totals } = model
  const zoom = months.length > 30
  const max = Math.max(...values.flat())

  return {
    ...baseOption(),
    grid: { left: 4, right: 16, top: 56, bottom: zoom ? 44 : 8, containLabel: true },
    legend: legendTop(series.map((serie) => serie.label), { line: true }),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { width: 1, type: 'solid' } },
      formatter: (params) => {
        const m = [].concat(params)[0]?.dataIndex
        if (months[m] === undefined) return ''
        // Du plus gros au plus petit : on lit tout de suite l'essentiel
        const rows = series
          .map((serie, s) => ({ serie, value: values[s][m] }))
          .filter((item) => item.value > 0)
          .sort((a, b) => b.value - a.value)
          .map((item) => ({ color: item.serie.color, label: item.serie.label, value: formatAmount(item.value) }))
        rows.push({ label: t('chart.total'), value: formatAmount(totals[m]), strong: true })
        return tooltipHtml(formatMonthKey(months[m].key), rows)
      },
    }),
    xAxis: categoryAxis(months.map((month) => formatMonthKeyTiny(month.key)), { boundaryGap: false }),
    yAxis: valueAxis(axisAmountFormatter(max)),
    dataZoom: zoom ? [zoomSlider()] : undefined,
    series: series.map((serie, s) => ({
      name: serie.label,
      type: 'line',
      data: values[s].map((value) => Math.round(value)),
      showSymbol: false,
      symbol: 'circle',
      symbolSize: 8,
      lineStyle: { width: 2, color: serie.color },
      itemStyle: { color: serie.color, borderColor: chartInk().surface, borderWidth: 2 }, // point cerclé du fond
      emphasis: { focus: 'series', lineStyle: { width: 3 } },
    })),
  }
}

export default {
  slug: 'assets-over-time',
  amounts: true, // suit le bouton Brut / Net (lib/amounts.js)
  get title() {
    return t('charts.assets.title')
  },
  get summary() {
    return t('charts.assets.summary')
  },
  table: 'history',
  projection: true, // + le mois prochain, tiré de portfolio (wealth/projection.py)
  get explain() {
    return tList('charts.assets.explain')
  },
  get source() {
    return t('charts.assets.source')
  },

  build(table) {
    const model = historyAssetMonthly(table)
    if (model.months.length < 2) return { empty: t('errors.twoMonths', { table: 'history' }) }

    const last = model.months.length - 1
    return {
      subtitle: monthsSubtitle(model.months, table),
      summary:
        t('charts.assets.a11y', {
          count: model.series.length,
          from: formatMonthKey(model.months[0].key),
          to: formatMonthKey(model.months[last].key),
          total: formatAmount(model.totals[last]),
        }),
      option: assetsPanelsOption(model),
      height: panelsHeight(assetPanels(model).length),
      table: assetMonthlyTable(model, (s, m) => formatAmount(model.values[s][m])),
      note: assetMonthlyNote(model),
    }
  },
}
