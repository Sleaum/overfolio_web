// Page « Volatilité » (/charts/volatility), entre les bulles et la corrélation : écart entre le dernier cours de chaque
// placement financier et son cours moyen des 290 derniers jours (200 séances de bourse), une barre par instrument, du
// plus bas au plus haut. Adresse du graphique seul : /charts/trend-gap.
//
// - Cours et moyenne : lus chez Yahoo Finance par le serveur (backend/wealth/trends.py), envoyés avec history
//   (`price_trends` : { ligne : { symbol, pct, price, average, currency, date } }), dans la devise de cotation : sans
//   l'effet du change, contrairement aux bulles. La période est la même pour tous, actions comme cryptos ;
// - placements : positions actuelles (sinon le dernier relevé), sans le patrimoine d'usage (lib/usageWealth.js), choisi
//   sur Snapshot ;
// - une barre = un symbole, toutes enveloppes confondues, montants additionnés ;
// - part du patrimoine financier couverte et placements sans moyenne (liquidités, fonds sans cotation…) dans la note.

import { findColumn, requireColumns, rowsOf, toLabel, toNumber } from '../aggregate.js'
import { baseOption, categoryAxis, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, currencySymbol, formatAmount, formatDateLong, formatDecimal2, percent } from '../format.js'
import { BLUE, NEGATIVE, assignAssetColors, chartInk } from '../palette.js'
import { lineKeyReader, matchLines, shortTicker } from '../lineKeys.js'
import { usageSubtypes, usageTest } from '../usageWealth.js'
import { signedPercent } from './flowData.js'
import { t } from '../../i18n/index.js'

const NAME_LENGTH = 22 // au-delà, le nom est coupé sur l'axe (entier dans l'infobulle et la vue Tableau)
const MAX_NAMES = 12 // placements sans moyenne nommés dans la note
const CASH = new Set(['fiat', 'cash', 'liquidités'])
const lower = (text) => String(text ?? '').trim().toLowerCase()

/**
 * { items : [{ symbol, name, asset, amount, pct, price, average, currency, date }] du plus bas au plus haut écart,
 *   missing : [noms, du plus gros au plus petit montant], total (patrimoine financier brut), covered (part des items) }.
 */
export function trendGaps(table, usageNames = usageSubtypes.value) {
  const cols = requireColumns(table, { date: ['Date'], instrument: ['Instrument'], value: ['Assets Master Currency'] })
  const asset = findColumn(table.columns, ['Asset'])
  const ticker = findColumn(table.columns, ['Ticker'])
  const keyOf = lineKeyReader(table.columns)
  const isUsageRow = usageTest(table, usageNames)
  const rows = rowsOf(table).filter((row) => row[cols.date] && toLabel(row[cols.instrument], ''))
  // Positions actuelles (mois prochain du serveur), sinon le dernier relevé de la feuille
  const latest = table?.projection?.rows ? table.projection.date : rows.map((row) => row[cols.date]).sort().pop()
  const current = rows.filter((row) => row[cols.date] === latest && toNumber(row[cols.value]) > 0 && !isUsageRow(row))

  const trends = table?.price_trends ?? {}
  const matches = matchLines([...new Set(current.map(keyOf))], Object.keys(trends))
  const items = new Map()
  const others = new Map()
  let total = 0
  for (const row of current) {
    const amount = toNumber(row[cols.value])
    const name = toLabel(row[cols.instrument], '')
    const type = asset ? toLabel(row[asset], '') : ''
    total += amount
    // Des liquidités ont parfois une devise pour Ticker (« USD » est aussi un ETF) : jamais de tendance
    const trend = CASH.has(lower(type)) ? null : trends[matches.get(keyOf(row))]
    if (!trend) {
      others.set(name, (others.get(name) ?? 0) + amount)
      continue
    }
    const item = items.get(trend.symbol)
    if (item) item.amount += amount
    else items.set(trend.symbol, { ...trend, name, ticker: ticker ? shortTicker(row[ticker]) : '', asset: type, amount })
  }
  // Deux titres de même nom : leur ticker les distingue
  const list = [...items.values()]
  const count = (name) => list.filter((item) => lower(item.name) === lower(name)).length
  const named = list.map(({ ticker: code, ...item }) => ({
    ...item,
    name: count(item.name) > 1 ? `${item.name} (${code || item.symbol})` : item.name,
  }))
  named.sort((a, b) => a.pct - b.pct)
  return {
    items: named,
    missing: [...others].sort((a, b) => b[1] - a[1]).map(([name]) => name),
    total,
    covered: named.reduce((sum, item) => sum + item.amount, 0),
  }
}

const short = (name) => (name.length > NAME_LENGTH ? `${name.slice(0, NAME_LENGTH - 1).trimEnd()}…` : name)

/** Cours public d'une part, avec ses centimes (comme Macro > Markets) : pas un montant à toi, donc pas masqué. */
const quote = (item, value) => `${formatDecimal2(value)} ${currencySymbol(item.currency)}`

/** Bornes de l'axe : `share` de l'étendue en plus de chaque côté, pour la valeur écrite au bout de la barre. */
function axisRange(values, share) {
  const low = Math.min(0, ...values)
  const high = Math.max(0, ...values)
  const room = Math.max((high - low) * share, 1)
  return { min: low < 0 ? Math.floor(low - room) : 0, max: high > 0 ? Math.ceil(high + room) : 0 }
}

/** Réglage téléphone (BaseChart `phone`) : noms et valeurs plus petits, plus de place au bout des barres, sans graduations. */
export const TREND_PHONE = {
  option: (option) => {
    const { rich, ...axisLabel } = option.yAxis.axisLabel
    const small = Object.fromEntries(Object.entries(rich).map(([key, style]) => [key, { ...style, fontSize: 11 }]))
    const [serie] = option.series
    return {
      ...option,
      xAxis: {
        ...option.xAxis,
        ...axisRange(serie.data.map((item) => item.value), 0.5),
        axisLabel: { show: false },
        splitLine: { show: false },
      },
      yAxis: { ...option.yAxis, axisLabel: { ...axisLabel, rich: small } },
      series: [{ ...serie, label: { ...serie.label, fontSize: 11 } }],
    }
  },
}

export function trendGapOption({ items, total }) {
  const { colors } = assignAssetColors([...new Set(items.map((item) => item.asset))])
  const types = [...colors.keys()]
  const rich = { name: { fontSize: 12, lineHeight: 18, color: chartInk().ink } }
  types.forEach((type, i) => {
    rich[`dot${i}`] = { fontSize: 12, lineHeight: 18, color: colors.get(type).color }
  })
  return {
    ...baseOption(),
    grid: { left: 4, right: 12, top: 8, bottom: 8, containLabel: true },
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const item = items[[].concat(params)[0]?.dataIndex]
        if (!item) return ''
        return tooltipHtml(item.name, [
          { color: item.pct < 0 ? NEGATIVE : BLUE, label: t('charts.trendGap.gap'), value: signedPercent(item.pct), strong: true },
          { label: t('charts.trendGap.price'), value: quote(item, item.price) },
          { label: t('charts.trendGap.average'), value: quote(item, item.average) },
          { label: t('charts.trendGap.weight'), value: `${percent(item.amount / total)} · ${formatAmount(item.amount)}` },
          ...(item.asset ? [{ color: colors.get(item.asset)?.color, label: t('charts.volatility.type'), value: item.asset }] : []),
        ])
      },
    }),
    xAxis: valueAxis(axisPercent, {
      ...axisRange(items.map((item) => item.pct), 0.18),
      axisLabel: { ...valueAxis(axisPercent).axisLabel, showMinLabel: false, showMaxLabel: false, hideOverlap: true },
    }),
    yAxis: categoryAxis(
      items.map((item) => item.symbol),
      {
        inverse: true,
        axisLine: { show: false },
        axisLabel: {
          interval: 0,
          rich,
          formatter: (symbol) => {
            const item = items.find((entry) => entry.symbol === symbol)
            return item ? `{name|${short(item.name).replace(/[{}|]/g, ' ')}} {dot${types.indexOf(item.asset)}|●}` : ''
          },
        },
      },
    ),
    series: [
      {
        type: 'bar',
        barMaxWidth: 16,
        data: items.map((item) => ({
          value: Number(item.pct.toFixed(2)),
          itemStyle: { color: item.pct < 0 ? NEGATIVE : BLUE, borderRadius: item.pct < 0 ? [4, 0, 0, 4] : [0, 4, 4, 0] },
          label: { position: item.pct < 0 ? 'left' : 'right' },
        })),
        label: { show: true, fontSize: 12, color: chartInk().ink, formatter: (p) => signedPercent(items[p.dataIndex].pct) },
        markLine: {
          silent: true,
          symbol: 'none',
          animation: false,
          label: { show: false },
          lineStyle: { type: 'solid', width: 1, color: chartInk().ink },
          data: [{ xAxis: 0 }],
        },
      },
    ],
  }
}

export default {
  slug: 'trend-gap',
  get title() {
    return t('charts.trendGap.title')
  },
  get summary() {
    return t('charts.trendGap.summary')
  },
  table: 'history',
  projection: 'positions', // + positions actuelles (mois prochain du serveur)
  phone: TREND_PHONE,
  get explain() {
    return [t('charts.trendGap.explain1'), t('charts.trendGap.explain2'), t('charts.trendGap.explain3')]
  },
  get source() {
    return t('charts.trendGap.source')
  },

  build(table) {
    const result = trendGaps(table)
    const { items, missing, total, covered } = result
    if (!items.length) return { empty: t('charts.trendGap.notYet') }
    const above = items.filter((item) => item.pct >= 0)
    const share = percent(above.reduce((sum, item) => sum + item.amount, 0) / covered)
    const headline = t('charts.trendGap.headline', { above: above.length, count: items.length, share }, items.length)
    const lowest = items[0]
    const highest = items[items.length - 1]
    const dates = items.map((item) => item.date).sort()
    const names = missing.slice(0, MAX_NAMES).join(', ') + (missing.length > MAX_NAMES ? '…' : '')
    return {
      subtitle: headline,
      summary: `${headline} ${t('charts.trendGap.a11y', {
        low: lowest.name,
        lowPct: signedPercent(lowest.pct),
        high: highest.name,
        highPct: signedPercent(highest.pct),
      })}`,
      option: trendGapOption(result),
      height: 48 + items.length * 30,
      table: {
        columns: [
          t('charts.volatility.investment'),
          t('charts.volatility.type'),
          t('charts.trendGap.gap'),
          t('charts.trendGap.price'),
          t('charts.trendGap.average'),
          t('charts.volatility.held'),
          t('charts.trendGap.weight'),
        ],
        numeric: [false, false, true, true, true, true, true],
        rows: items.map((item) => [
          item.name,
          item.asset,
          signedPercent(item.pct),
          quote(item, item.price),
          quote(item, item.average),
          formatAmount(item.amount),
          percent(item.amount / total),
        ]),
      },
      note: [
        t('charts.trendGap.note'),
        t('charts.trendGap.covered', { share: percent(covered / total) }),
        missing.length ? t('charts.trendGap.missing', { names }) : '',
        t('charts.trendGap.asOf', { date: formatDateLong(dates[dates.length - 1]) }),
      ]
        .filter(Boolean)
        .join(' '),
    }
  },
}
