// Portfolio Flow : entrées, sorties et impôts mois par mois. Table `inout`, colonnes date, in, out et tax (facultative).
// Échelle en racine carrée : une barre mesure √montant, vers le haut pour les entrées, vers le bas pour les sorties et
// les impôts. Deux fois plus haute = quatre fois plus : un gros versement n'écrase pas les mois ordinaires, et 1 000 et
// 20 000 se distinguent nettement. Graduations sur des montants ronds (1, 2, 5 × 10ⁿ). L'infobulle et la vue Tableau
// donnent les vrais montants.
// Avec la colonne Wealth de inout (« Patrimoine » : financier ou usage), un choix au-dessus du graphique (`toggle`,
// lib/inoutScope.js) ne montre que les lignes d'un patrimoine.

import { buildInOut, findColumn, requireColumns, rowsOf } from '../aggregate.js'
import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis, zoomSlider } from '../chartTheme.js'
import { usageFlowTest } from '../flowWealth.js'
import { INOUT_SCOPES, inoutScope, setInoutScope } from '../inoutScope.js'
import { axisAmountFormatter, formatAmount, formatMonthKey } from '../format.js'
import { BLUE, NEGATIVE, NEGATIVE_2 } from '../palette.js'
import { dataSubtitle } from './common.js'
import { t, tList } from '../../i18n/index.js'

/** Montant -> hauteur de barre : √|montant|, avec le signe (0 reste 0). */
export const signedRoot = (value) => Math.sign(value) * Math.sqrt(Math.abs(value))

const MIN_GAP = 0.055 // écart minimal entre deux graduations, en part de la hauteur : leurs textes ne se touchent pas

/**
 * Montants ronds (1, 2, 5 × 10ⁿ) à graduer jusqu'à `limit`, du plus grand au plus petit, sans ceux trop serrés.
 * `span` : hauteur totale de l'axe, en racine carrée.
 */
export function rootTicks(limit, span) {
  const ticks = []
  for (let decade = Math.floor(Math.log10(Math.max(1, limit))); decade >= 0; decade -= 1) {
    for (const digit of [5, 2, 1]) {
      const amount = digit * 10 ** decade
      const height = Math.sqrt(amount)
      const above = ticks.length ? Math.sqrt(ticks[ticks.length - 1]) : Infinity
      if (amount <= limit && height >= MIN_GAP * span && above - height >= MIN_GAP * span) ticks.push(amount)
    }
  }
  return ticks
}

/** Axe des montants, gradué aux seules hauteurs `ticks` (les lignes de la grille suivent celles d'`axisTick`, même masqué). */
function rootAxis(axisLabel, bounds, ticks) {
  const axis = valueAxis(axisLabel, bounds)
  return { ...axis, axisLabel: { ...axis.axisLabel, customValues: ticks }, axisTick: { ...axis.axisTick, customValues: ticks } }
}

export function inoutOption(months, { hasTax }) {
  const max = Math.max(...months.map((month) => Math.max(month.inflow, month.outflow, hasTax ? month.tax : 0)))
  const zoom = months.length > 24
  // Bornes de l'axe : la plus grosse entrée du mois en haut, la plus grosse sortie (ou impôt) en bas
  const up = Math.max(0, ...months.map((month) => month.inflow))
  const down = Math.max(0, ...months.map((month) => Math.max(month.outflow, hasTax ? month.tax : 0)))
  const top = up > 0 ? signedRoot(up) : 1
  const bottom = -Math.sqrt(down)
  const ticks = [...rootTicks(down, top - bottom).map((amount) => -signedRoot(amount)), 0, ...rootTicks(up, top - bottom).reverse().map(signedRoot)]
  const amountLabel = axisAmountFormatter(max)
  // Hauteur -> montant de la graduation (rond : l'arrondi rend le montant exact)
  const axisLabel = (value) => amountLabel(Math.sign(value) * Math.round(value ** 2))
  // `down` : barre vers le bas (sorties, impôts), coins arrondis en bas
  const bar = (name, color, values, below = false) => ({
    name,
    type: 'bar',
    data: values.map((value) => (value > 0 ? (below ? -1 : 1) * signedRoot(value) : 0)),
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
    yAxis: rootAxis(axisLabel, { min: bottom, max: top }, ticks),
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
  get explain() {
    return tList('charts.inout.explain')
  },
  get source() {
    return t('charts.inout.source')
  },

  toggle: {
    value: inoutScope,
    set: setInoutScope,
    testid: 'inout-scope',
    get label() {
      return t('flowSplit.label')
    },
    get options() {
      return INOUT_SCOPES.map((value) => ({ value, label: t(`flowSplit.${value}`) }))
    },
  },

  build(table) {
    const cols = requireColumns(table, { date: ['Date'], inflow: ['In'], outflow: ['Out'] })
    const tax = findColumn(table.columns, ['Tax'])
    // Un seul patrimoine : les lignes de l'autre comptent pour zéro, pour garder les mêmes mois
    const isUsage = usageFlowTest(table)
    const scope = isUsage ? inoutScope.value : 'all'
    const rows = rowsOf(table).map((row) =>
      scope === 'all' || isUsage?.(row) === (scope === 'usage') ? row : { [cols.date]: row[cols.date] },
    )
    const months = buildInOut(rows, { ...cols, tax })
    if (!months.length) {
      return { empty: t('errors.noDates', { table: 'inout' }) }
    }

    const totalIn = months.reduce((sum, month) => sum + month.inflow, 0)
    const totalOut = months.reduce((sum, month) => sum + month.outflow, 0)
    const totalTax = months.reduce((sum, month) => sum + month.tax, 0)

    const summary = t(tax ? 'charts.inout.a11yTax' : 'charts.inout.a11y', {
      from: formatMonthKey(months[0].key),
      to: formatMonthKey(months[months.length - 1].key),
      in: formatAmount(totalIn),
      out: formatAmount(totalOut),
      tax: formatAmount(totalTax),
    })

    return {
      subtitle: dataSubtitle(table, 'subtitle.movesUntil'),
      toggle: Boolean(isUsage),
      summary: scope === 'all' ? summary : `${t(`flowSplit.${scope}`)}. ${summary}`,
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
