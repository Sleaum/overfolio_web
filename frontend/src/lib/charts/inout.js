// Portfolio Flow : entrées, sorties et impôts mois par mois. Table `inout`, colonnes date, in, out et tax (facultative).
// Échelle logarithmique symétrique : une barre mesure log10(1 + montant), vers le haut pour les entrées, vers le bas pour
// les sorties et les impôts. Un gros versement n'écrase plus les mois ordinaires ; les graduations tombent sur 10, 100,
// 1 000, 10 000… L'infobulle et la vue Tableau donnent les vrais montants.

import { buildInOut, findColumn, requireColumns, rowsOf } from '../aggregate.js'
import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis, zoomSlider } from '../chartTheme.js'
import { axisAmountFormatter, formatAmount, formatMonthKey } from '../format.js'
import { BLUE, NEGATIVE, NEGATIVE_2 } from '../palette.js'
import { dataSubtitle } from './common.js'
import { t, tList } from '../../i18n/index.js'

/** Montant -> hauteur de barre : log10(1 + |montant|), avec le signe (0 reste 0). */
export const signedLog = (value) => Math.sign(value) * Math.log10(1 + Math.abs(value))

export function inoutOption(months, { hasTax }) {
  const max = Math.max(...months.map((month) => Math.max(month.inflow, month.outflow, hasTax ? month.tax : 0)))
  const zoom = months.length > 24
  // Bornes de l'axe : la plus grosse entrée du mois en haut, la plus grosse sortie (ou impôt) en bas, pas la décade
  // suivante ; graduations sur les décades entières entre les deux (ECharts écrit aussi les deux bornes)
  const up = Math.max(0, ...months.map((month) => month.inflow))
  const down = Math.max(0, ...months.map((month) => Math.max(month.outflow, hasTax ? month.tax : 0)))
  const top = up > 0 ? signedLog(up) : 1
  const bottom = down > 0 ? -signedLog(down) : 0
  const amountLabel = axisAmountFormatter(max)
  // Hauteur -> montant : 10^n sur une graduation entière (« 1 k€ »), sinon l'inverse exact (borne : « 23,2 k€ »)
  const amountAt = (value) => {
    const abs = Math.abs(value)
    return Math.sign(value) * (Number.isInteger(abs) ? 10 ** abs : Math.round(10 ** abs - 1))
  }
  const axisLabel = (value) => amountLabel(amountAt(value))
  // `down` : barre vers le bas (sorties, impôts), coins arrondis en bas
  const bar = (name, color, values, below = false) => ({
    name,
    type: 'bar',
    data: values.map((value) => (value > 0 ? (below ? -1 : 1) * signedLog(value) : 0)),
    barMaxWidth: 18,
    barGap: '15%',
    barCategoryGap: '40%',
    itemStyle: { color, borderRadius: below ? [0, 0, 4, 4] : [4, 4, 0, 0] },
  })

  return {
    ...baseOption(),
    grid: { left: 4, right: 8, top: 40, bottom: zoom ? 44 : 8, containLabel: true },
    legend: legendTop(hasTax ? [t('charts.inout.in'), t('charts.inout.out'), t('charts.inout.tax')] : [t('charts.inout.in'), t('charts.inout.out')]),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const first = [].concat(params)[0]
        const month = months[first?.dataIndex]
        if (!month) return ''
        /** @type {import('../types.js').TooltipRow[]} */
        const rows = [
          { color: BLUE, label: t('charts.inout.in'), value: formatAmount(month.inflow) },
          { color: NEGATIVE, label: t('charts.inout.out'), value: formatAmount(month.outflow) },
        ]
        if (hasTax) rows.push({ color: NEGATIVE_2, label: t('charts.inout.tax'), value: formatAmount(month.tax) })
        rows.push({ label: t('charts.inout.monthBalance'), value: formatAmount(month.inflow - month.outflow - month.tax), strong: true })
        return tooltipHtml(formatMonthKey(month.key), rows)
      },
    }),
    xAxis: categoryAxis(months.map((month) => formatMonthKey(month.key))),
    yAxis: valueAxis(axisLabel, { min: bottom, max: top, interval: 1 }),
    dataZoom: zoom ? [zoomSlider()] : undefined,
    series: [
      bar(t('charts.inout.in'), BLUE, months.map((month) => month.inflow)),
      bar(t('charts.inout.out'), NEGATIVE, months.map((month) => month.outflow), true),
      ...(hasTax ? [bar(t('charts.inout.tax'), NEGATIVE_2, months.map((month) => month.tax), true)] : []),
    ],
  }
}

export default {
  slug: 'inflows-outflows',
  get title() {
    return t('charts.inout.title')
  },
  get summary() {
    return t('charts.inout.summary')
  },
  table: 'inout',
  minWidth: 720,
  get explain() {
    return tList('charts.inout.explain')
  },
  get source() {
    return t('charts.inout.source')
  },

  build(table) {
    const cols = requireColumns(table, { date: ['Date'], inflow: ['In'], outflow: ['Out'] })
    const tax = findColumn(table.columns, ['Tax'])
    const months = buildInOut(rowsOf(table), { ...cols, tax })
    if (!months.length) {
      return { empty: t('errors.noDates', { table: 'inout' }) }
    }

    const totalIn = months.reduce((sum, month) => sum + month.inflow, 0)
    const totalOut = months.reduce((sum, month) => sum + month.outflow, 0)
    const totalTax = months.reduce((sum, month) => sum + month.tax, 0)

    return {
      subtitle: dataSubtitle(table, 'subtitle.movesUntil'),
      summary: t(tax ? 'charts.inout.a11yTax' : 'charts.inout.a11y', {
        from: formatMonthKey(months[0].key),
        to: formatMonthKey(months[months.length - 1].key),
        in: formatAmount(totalIn),
        out: formatAmount(totalOut),
        tax: formatAmount(totalTax),
      }),
      option: inoutOption(months, { hasTax: Boolean(tax) }),
      height: 400,
      table: {
        columns: [
          t('chart.month'),
          t('charts.inout.in'),
          t('charts.inout.out'),
          ...(tax ? [t('charts.inout.tax')] : []),
          t('charts.inout.balance'),
        ],
        numeric: [false, true, true, ...(tax ? [true] : []), true],
        rows: [
          ...[...months]
            .reverse()
            .map((m) => [
              formatMonthKey(m.key),
              formatAmount(m.inflow),
              formatAmount(m.outflow),
              ...(tax ? [formatAmount(m.tax)] : []),
              formatAmount(m.inflow - m.outflow - m.tax),
            ]),
          [t('chart.total'), formatAmount(totalIn), formatAmount(totalOut), ...(tax ? [formatAmount(totalTax)] : []), formatAmount(totalIn - totalOut - totalTax)],
        ],
      },
    }
  },
}
