// Page « Volatilité » (/charts/volatility), en haut : corrélation entre les variations de prix de tes placements, deux à
// deux, en tableau coloré (carte de chaleur). Adresse du graphique seul : /charts/correlation.
//
// Calcul, à partir de la table `history` avec tes positions actuelles (comme les graphiques de Volatility) :
// - un placement = un Ticker (colonne Ticker, sinon Instrument), toutes enveloppes confondues : montants et quantités
//   additionnés à chaque relevé ; prix unitaire = Assets Master Currency / Quantity (change compris, sans tes achats ni
//   tes ventes) ;
// - les liquidités, l'immobilier et les biens sans cours (NOT_QUOTED de volatility.js) sont écartés ;
// - une variation par mois : entre deux relevés du placement séparés de 45 jours au plus, rangée au mois du second ;
// - corrélation de Pearson des variations mensuelles des deux placements, sur les mois où les deux en ont une, à partir
//   de MIN_COMMON mois communs (sinon « – ») ;
// - placements affichés : ceux détenus au dernier relevé (ou aujourd'hui), du plus gros au plus petit montant, au plus
//   MAX_TICKERS ; les autres sont nommés dans la note.

import { DataError, findColumn, requireColumns, rowsOf, toLabel, toNumber } from '../aggregate.js'
import { baseOption, categoryAxis, tooltipBox, tooltipHtml } from '../chartTheme.js'
import { isoToTimestamp } from '../dates.js'
import { currencyLabel, formatDateLong, formatDecimal2, formatMonthKey } from '../format.js'
import { BLUE, NEGATIVE, chartInk, textOn } from '../palette.js'
import { t } from '../../i18n/index.js'
import { splitRatio } from '../splits.js'
import { NOT_QUOTED } from './volatility.js'

export const MIN_COMMON = 6
export const MAX_TICKERS = 20
const MAX_GAP_DAYS = 45
const DAY = 86_400_000
const lower = (text) => String(text ?? '').trim().toLowerCase()

/** Corrélation de Pearson de deux séries de même longueur, ou null (moins de MIN_COMMON valeurs, série constante). */
export function pearson(xs, ys) {
  const n = xs.length
  if (n < MIN_COMMON) return null
  const mx = xs.reduce((s, x) => s + x, 0) / n
  const my = ys.reduce((s, y) => s + y, 0) / n
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my)
    sxx += (xs[i] - mx) ** 2
    syy += (ys[i] - my) ** 2
  }
  return sxx > 0 && syy > 0 ? Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy))) : null
}

/**
 * Variations mensuelles des prix de chaque Ticker et matrice de corrélation.
 * Retourne { tickers: [{ name, amount, months }], matrix: [[{ value, common }]], from, to, others: [noms] }.
 */
export function correlations(table) {
  const cols = requireColumns(table, { date: ['Date'], quantity: ['Quantity'], value: ['Assets Master Currency'] })
  const ticker = findColumn(table.columns, ['Ticker'])
  const instrument = findColumn(table.columns, ['Instrument'])
  if (!ticker && !instrument) requireColumns(table, { ticker: ['Ticker', 'Instrument'] })
  const asset = findColumn(table.columns, ['Asset'])
  const projection = table?.projection?.rows && table.projection.source_date ? table.projection : null
  const current = Boolean(projection) && rowsOf(table).some((row) => row[cols.date] === projection.date)

  // Montants et quantités par Ticker et par relevé (positions actuelles à leur date)
  const records = new Map() // nom -> Map(iso -> { amount, quantity })
  for (const row of rowsOf(table)) {
    let iso = row[cols.date]
    if (!iso) continue
    if (current) {
      if (iso === projection.date) iso = projection.source_date
      else if (iso >= projection.source_date) continue
    }
    if (asset && NOT_QUOTED.has(lower(row[asset]))) continue
    const name = toLabel(ticker ? row[ticker] : '', '') || toLabel(instrument ? row[instrument] : '', '')
    if (!name) continue
    const amount = toNumber(row[cols.value])
    const quantity = toNumber(row[cols.quantity])
    if (!(amount > 0 && quantity > 0)) continue
    const byDate = records.get(name) ?? records.set(name, new Map()).get(name)
    const sum = byDate.get(iso) ?? { amount: 0, quantity: 0 }
    byDate.set(iso, { amount: sum.amount + amount, quantity: sum.quantity + quantity })
  }
  const allDates = [...new Set([...records.values()].flatMap((byDate) => [...byDate.keys()]))].sort()
  const latest = allDates[allDates.length - 1]
  if (!latest) return { tickers: [], matrix: [], from: '', to: '', others: [], current }

  // Variation du prix d'un relevé au suivant (dernier relevé de chaque mois), rangée au mois du second
  const returnsOf = (byDate) => {
    const lastOfMonth = new Map()
    for (const iso of [...byDate.keys()].sort()) lastOfMonth.set(iso.slice(0, 7), iso)
    const dates = [...lastOfMonth.values()]
    const out = new Map()
    for (let i = 1; i < dates.length; i++) {
      const a = byDate.get(dates[i - 1])
      const b = byDate.get(dates[i])
      if (isoToTimestamp(dates[i]) - isoToTimestamp(dates[i - 1]) > MAX_GAP_DAYS * DAY) continue
      // Division de titres entre les deux relevés : prix ramenés aux mêmes parts (lib/splits.js)
      out.set(dates[i].slice(0, 7), (b.amount / b.quantity / (a.amount / a.quantity)) * splitRatio(a, b) - 1)
    }
    return out
  }

  const held = [...records.entries()]
    .filter(([, byDate]) => byDate.has(latest))
    .map(([name, byDate]) => ({ name, amount: byDate.get(latest).amount, returns: returnsOf(byDate) }))
    .sort((a, b) => b.amount - a.amount)
  const shown = held.slice(0, MAX_TICKERS)
  const matrix = shown.map((a) =>
    shown.map((b) => {
      const keys = [...a.returns.keys()].filter((key) => b.returns.has(key))
      if (a === b) return { value: keys.length >= MIN_COMMON ? 1 : null, common: keys.length }
      return { value: pearson(keys.map((key) => a.returns.get(key)), keys.map((key) => b.returns.get(key))), common: keys.length }
    }),
  )
  const months = shown.flatMap((item) => [...item.returns.keys()]).sort()
  return {
    tickers: shown.map((item) => ({ name: item.name, amount: item.amount, months: item.returns.size })),
    matrix,
    from: months[0] ?? '',
    to: months[months.length - 1] ?? '',
    others: held.slice(MAX_TICKERS).map((item) => item.name),
    latest,
    current,
  }
}

/** Mélange de deux couleurs "#rrggbb" : 0 = la première, 1 = la seconde. */
function mix(from, to, amount) {
  const channel = (hex, i) => parseInt(hex.slice(i, i + 2), 16)
  return `#${[1, 3, 5]
    .map((i) => Math.round(channel(from, i) + (channel(to, i) - channel(from, i)) * amount).toString(16).padStart(2, '0'))
    .join('')}`
}

export function correlationOption({ tickers, matrix }) {
  const names = tickers.map((item) => item.name)
  const neutral = chartInk().grid
  const colorOf = (value) => (value === null ? chartInk().surface : mix(neutral, value < 0 ? NEGATIVE : BLUE, Math.abs(value)))
  const data = []
  matrix.forEach((row, y) =>
    row.forEach((cell, x) => {
      const color = colorOf(cell.value)
      data.push({
        value: [x, y, cell.value === null ? '-' : Number(cell.value.toFixed(2))],
        cell: { ...cell, a: names[y], b: names[x] },
        itemStyle: { color, borderColor: chartInk().surface, borderWidth: 2, borderRadius: 4 },
        label: { color: textOn(color === chartInk().surface ? neutral : color) },
      })
    }),
  )
  return {
    ...baseOption(),
    grid: { left: 4, right: 8, top: 8, bottom: 8, containLabel: true },
    tooltip: tooltipBox({
      trigger: 'item',
      formatter: (p) => {
        const cell = p?.data?.cell
        if (!cell) return ''
        return tooltipHtml(`${cell.a} · ${cell.b}`, [
          { label: t('charts.correlation.value'), value: cell.value === null ? '–' : formatDecimal2(cell.value), strong: true },
          { label: t('charts.correlation.common'), value: String(cell.common) },
        ])
      },
    }),
    // Obligatoire pour une carte de chaleur ; mêmes couleurs que les cases : neutre à 0, bleu ou rouge plein à ±1
    visualMap: { show: false, dimension: 2, min: -1, max: 1, inRange: { color: [NEGATIVE, neutral, BLUE] } },
    xAxis: categoryAxis(names, {
      position: 'top',
      axisLine: { show: false },
      splitArea: { show: false },
      axisLabel: { interval: 0, rotate: names.length > 6 ? 45 : 0, fontSize: 11 },
    }),
    yAxis: categoryAxis(names, { inverse: true, axisLine: { show: false }, axisLabel: { interval: 0, fontSize: 11 } }),
    series: [
      {
        type: 'heatmap',
        data,
        label: { show: true, fontSize: names.length > 12 ? 9 : 11, formatter: (p) => (p?.data?.cell?.value === null ? '–' : formatDecimal2(p.data.cell.value)) },
        emphasis: { itemStyle: { borderColor: chartInk().ink, borderWidth: 1 } },
      },
    ],
  }
}

export default {
  slug: 'correlation',
  get title() {
    return t('charts.correlation.title')
  },
  get summary() {
    return t('charts.correlation.summary')
  },
  table: 'history',
  projection: 'positions', // + positions actuelles (mois prochain du serveur), à leur date
  minWidth: 560, // carte de chaleur : une grille de cases, comme un tableau ; défile sur téléphone
  get explain() {
    return [
      t('charts.correlation.explain1'),
      t('charts.correlation.explain2', { currency: currencyLabel(), min: MIN_COMMON }),
      t('charts.correlation.explain3', { max: MAX_TICKERS }),
    ]
  },
  get source() {
    return t('charts.correlation.source')
  },

  build(table) {
    const result = correlations(table)
    if (!result.tickers.length) return { empty: t('charts.envelopes.noRecord') }
    if (result.tickers.length < 2) throw new DataError(t('charts.correlation.needTwo'))
    if (!result.matrix.some((row, y) => row.some((cell, x) => x !== y && cell.value !== null))) {
      return { empty: t('charts.correlation.notEnough', { min: MIN_COMMON }) }
    }
    const names = result.tickers.map((item) => item.name)
    const pairs = []
    result.matrix.forEach((row, y) => row.forEach((cell, x) => x > y && cell.value !== null && pairs.push({ a: names[y], b: names[x], value: cell.value })))
    pairs.sort((p, q) => p.value - q.value)
    const lowest = pairs[0]
    const highest = pairs[pairs.length - 1]
    const short = result.tickers.filter((item) => item.months < MIN_COMMON).map((item) => item.name)
    return {
      subtitle: t('charts.correlation.range', { from: formatMonthKey(result.from), to: formatMonthKey(result.to) }),
      summary: t('charts.correlation.a11y', {
        count: names.length,
        high: `${highest.a} · ${highest.b}`,
        highValue: formatDecimal2(highest.value),
        low: `${lowest.a} · ${lowest.b}`,
        lowValue: formatDecimal2(lowest.value),
      }),
      option: correlationOption(result),
      height: 90 + names.length * 34,
      table: {
        columns: [t('charts.correlation.ticker'), ...names],
        numeric: [false, ...names.map(() => true)],
        rows: result.matrix.map((row, y) => [names[y], ...row.map((cell) => (cell.value === null ? '–' : formatDecimal2(cell.value)))]),
      },
      note: [
        t('charts.correlation.note'),
        short.length ? t('charts.correlation.short', { min: MIN_COMMON, names: short.join(', ') }) : '',
        result.others.length ? t('charts.correlation.others', { max: MAX_TICKERS, names: result.others.join(', ') }) : '',
        result.current ? t('charts.volatility.current', { date: formatDateLong(result.latest) }) : '',
      ]
        .filter(Boolean)
        .join(' '),
    }
  },
}
