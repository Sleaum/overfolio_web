// Portfolio Flow : patrimoine à chaque relevé (barres), sa tendance (droite des moindres carrés) et tes objectifs.
// Table `history` : la colonne de la devise d'affichage (« EUR » par défaut, ajoutée par le serveur) si elle existe,
// sinon Assets Master Currency.
// Une ligne sans type d'actif ni instrument (seulement une date et un montant) est un objectif, pas un relevé :
// elle est tracée à part (points reliés en pointillés) et n'entre ni dans les barres ni dans la tendance.
// Axe du temps : de la première date de history à la plus tardive entre sa dernière date et la date visée de ton plan,
// dont le montant (un triangle) rejoint la ligne des objectifs. Une année choisie sur Flow reste dans cette année.

import { DataError, columnNames, findColumn, requireColumns, rowsOf, toLabel, toNumber } from '../aggregate.js'
import { displayCurrency } from '../displayCurrency.js'
import { axisLabelStyle, baseOption, legendTop, tooltipBox, tooltipHtml, valueAxis, zoomSlider } from '../chartTheme.js'
import { axisAmountFormatter, currencyLabel, formatAmount, formatDateLong, formatDateNumeric, formatMonthYear } from '../format.js'
import { BLUE, NAVY, PALE_BLUE } from '../palette.js'
import { isoToTimestamp, monthsBetween } from '../dates.js'
import { currencyColumn, linearTrend, monthlyRows, recordsUntil } from './flowData.js'
import { goalFor, profileGoal } from '../goal.js'
import { priceLevel } from '../plan.js'
import { planInflation } from '../planLegacy.js'
import { t, tList } from '../../i18n/index.js'

const DAY = 86_400_000
// Noms des séries (légende, infobulle), dans la langue active
const BARS = () => t('charts.trend.bars', { currency: currencyLabel() })
const TREND = () => t('charts.trend.trend')
const GOALS = () => t('charts.trend.goals')
const PLAN = () => t('charts.trend.planGoal')

/** Montant visé du plan, en monnaie de sa date. */
function goalAtDate({ amount, iso }) {
  const today = new Date().toISOString().slice(0, 10)
  return Math.round(amount * priceLevel(planInflation(), Math.max(0, monthsBetween(today, iso))))
}

/**
 * Sépare les relevés des objectifs. Objectif : une ligne datée, avec un montant, mais sans type d'actif ni instrument
 * (si la table n'a aucune de ces deux colonnes, il n'y a pas d'objectif). Retourne { totals: Map(iso -> somme des relevés),
 * goals: [[timestamp, montant]] triés }.
 */
export function splitGoals(rows, dateColumn, valueColumn, labelColumns) {
  const totals = new Map()
  const goals = new Map()
  for (const row of rows) {
    const iso = row[dateColumn]
    if (!iso) continue
    const value = toNumber(row[valueColumn])
    const isGoal = labelColumns.length > 0 && labelColumns.every((column) => !toLabel(row[column], ''))
    const target = isGoal ? goals : totals
    target.set(iso, (target.get(iso) ?? 0) + value)
  }
  return {
    totals,
    goals: [...goals.entries()]
      .filter(([, value]) => value > 0)
      .map(([iso, value]) => [isoToTimestamp(iso), Math.round(value)])
      .sort((a, b) => a[0] - b[0]),
  }
}

/** Montant de la ligne des objectifs (points reliés) à une date, ou null hors de leur période. */
function goalAt(goals, ts) {
  for (let i = 1; i < goals.length; i++) {
    const [t0, v0] = goals[i - 1]
    const [t1, v1] = goals[i]
    if (ts >= t0 && ts <= t1) return t1 === t0 ? v1 : v0 + ((v1 - v0) * (ts - t0)) / (t1 - t0)
  }
  return goals.length === 1 && goals[0][0] === ts ? goals[0][1] : null
}

/**
 * Droite brisée `points` ([[timestamp, montant]] triés) avec un point intermédiaire au début de chaque mois. Le zoom ne
 * garde que les points de la période affichée : les droites y restent tracées, et l'axe des montants s'arrête au plus
 * haut montant visible. Les points ajoutés sont sans symbole.
 */
export function monthlyLine(points) {
  return points.flatMap(([t1, v1], i) => {
    if (!i) return [[t1, v1]]
    const [t0, v0] = points[i - 1]
    const between = []
    const month = new Date(t0)
    let ts = Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1)
    while (ts < t1) {
      between.push({ value: [ts, Math.round(v0 + ((v1 - v0) * (ts - t0)) / (t1 - t0))], symbol: 'none' })
      month.setTime(ts)
      ts = Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1)
    }
    return [...between, [t1, v1]]
  })
}

export function trendOption(points, trend, goals = [], { plan = null, from = points[0][0], to = points[points.length - 1][0] } = {}) {
  const first = points[0][0]
  // Une seule ligne d'objectifs : ceux de history et celui du plan, qui remplace un objectif de history à la même date
  const line = plan ? [...goals.filter(([ts]) => ts !== plan[0]), plan].sort((a, b) => a[0] - b[0]) : goals
  const lastPoint = points[points.length - 1][0]
  // La tendance est prolongée jusqu'à la fin de l'axe, pour la comparer aux objectifs
  const last = Math.max(lastPoint, to)
  const zoom = points.length > 24 || line.length > 0
  const max = Math.max(...points.map(([, value]) => value), trend.at(last), ...line.map(([, value]) => value))
  const byTimestamp = new Map(points)
  const legend = [BARS(), TREND(), ...(line.length ? [GOALS()] : [])]

  return {
    ...baseOption(),
    grid: { left: 4, right: 12, top: 40, bottom: zoom ? 44 : 8, containLabel: true },
    legend: legendTop(legend),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { width: 1, type: 'solid' } },
      formatter: (params) => {
        const item = [].concat(params).find((p) => p.seriesName === BARS() || p.seriesName === GOALS())
        if (!item) return ''
        const ts = item.value[0]
        const rows = []
        if (byTimestamp.has(ts)) rows.push({ color: PALE_BLUE, label: BARS(), value: formatAmount(byTimestamp.get(ts)), strong: true })
        rows.push({ color: NAVY, label: TREND(), value: formatAmount(trend.at(ts)) })
        const goal = line.length ? goalAt(line, ts) : null
        if (goal !== null) rows.push({ color: BLUE, label: plan?.[0] === ts ? PLAN() : GOALS(), value: formatAmount(goal), strong: !byTimestamp.has(ts) })
        return tooltipHtml(formatDateLong(ts), rows)
      },
    }),
    xAxis: {
      type: 'time',
      min: from,
      max: last,
      axisTick: { show: false },
      splitLine: { show: false },
      axisLabel: { ...axisLabelStyle, hideOverlap: true, formatter: (value) => formatMonthYear(value) },
    },
    yAxis: valueAxis(axisAmountFormatter(max)),
    dataZoom: zoom ? [zoomSlider()] : undefined,
    series: [
      {
        name: BARS(),
        type: 'bar',
        data: points,
        barMinWidth: 3,
        barMaxWidth: 10,
        itemStyle: { color: PALE_BLUE, borderRadius: [2, 2, 0, 0] },
      },
      {
        name: TREND(),
        type: 'line',
        data: monthlyLine([
          [first, Math.round(trend.at(first))],
          [lastPoint, Math.round(trend.at(lastPoint))],
        ]),
        showSymbol: false,
        silent: true,
        lineStyle: { width: 2, color: NAVY },
        itemStyle: { color: NAVY },
        z: 3,
      },
      ...(last > lastPoint
        ? [
            {
              // Prolongement de la tendance jusqu'au dernier objectif : en pointillés, ce n'est pas une donnée
              name: TREND(),
              type: 'line',
              data: monthlyLine([
                [lastPoint, Math.round(trend.at(lastPoint))],
                [last, Math.round(trend.at(last))],
              ]),
              showSymbol: false,
              silent: true,
              lineStyle: { width: 2, color: NAVY, type: 'dashed' },
              itemStyle: { color: NAVY },
              z: 3,
            },
          ]
        : []),
      ...(line.length
        ? [
            {
              name: GOALS(),
              type: 'line',
              data: monthlyLine(line).map((item) => (item[0] === plan?.[0] ? { value: item, symbol: 'triangle', symbolSize: 13 } : item)),
              symbol: 'diamond',
              symbolSize: 11,
              lineStyle: { width: 2, color: BLUE, type: 'dotted' },
              itemStyle: { color: BLUE },
              z: 4,
            },
          ]
        : []),
    ],
  }
}

export default {
  slug: 'wealth-trend',
  amounts: true, // suit le bouton Brut / Net (lib/amounts.js)
  get title() {
    return t('charts.trend.title')
  },
  get summary() {
    return t('charts.trend.summary', { currency: currencyLabel() })
  },
  table: 'history',
  projection: true, // + le mois prochain, tiré de portfolio (wealth/projection.py)
  // Page Flow : une tendance sur quelques mois ne dirait rien, le curseur des mois ne s'applique pas (l'année, si)
  allMonths: true,
  get explain() {
    return tList('charts.trend.explain', { currency: currencyLabel() })
  },
  get source() {
    return t('charts.trend.source')
  },

  build(table) {
    const cols = requireColumns(table, { date: ['Date'] })
    const valueColumn =
      currencyColumn(table, displayCurrency.value) ?? findColumn(table.columns, ['Assets Master Currency'])
    if (!valueColumn) {
      throw new DataError(
        t('charts.trend.noColumn', {
          code: displayCurrency.value,
          table: table?.name ?? 'history',
          available: columnNames(table).join(', ') || t('data.none'),
        }),
      )
    }

    const labelColumns = [findColumn(table.columns, ['Asset']), findColumn(table.columns, ['Instrument'])].filter(Boolean)
    const split = splitGoals(monthlyRows(rowsOf(table), cols.date), cols.date, valueColumn, labelColumns)
    const { totals, goals } = split
    // Le montant visé de ton plan (lib/goal.js), s'il a une date, en plus des lignes d'objectif de history. Le plan est en
    // monnaie d'aujourd'hui et ce graphique en monnaie de chaque date : le montant grossit avec l'inflation du plan.
    // Une année choisie (table.year, filterByYear) ne montre que le plan qui y tombe
    const mine = goalFor(profileGoal.value, displayCurrency.value)
    const planned = mine.amount && mine.iso && (!table.year || mine.iso.startsWith(`${table.year}-`))
    const plan = planned ? [isoToTimestamp(mine.iso), goalAtDate(mine)] : null
    const points = [...totals.entries()]
      .filter(([, value]) => value > 0)
      .map(([iso, value]) => [isoToTimestamp(iso), Math.round(value)])
      .sort((a, b) => a[0] - b[0])
    if (points.length < 2) return { empty: t('charts.trend.twoRecords') }

    const { slope, intercept } = linearTrend(points)
    const trend = { at: (ts) => slope * ts + intercept }
    const perYear = slope * DAY * 365.25
    const last = points[points.length - 1]
    const allGoals = [...goals, ...(plan ? [plan] : [])].sort((a, b) => a[0] - b[0])
    const nextGoal = allGoals.find(([ts]) => ts > last[0]) ?? null
    // Axe du temps : toutes les dates de history, objectifs compris, et la date visée du plan
    const dates = rowsOf(table).filter((row) => row[cols.date]).map((row) => isoToTimestamp(row[cols.date]))
    if (plan) dates.push(plan[0])
    const goalText = nextGoal
      ? ` ${t('charts.trend.nextGoal', { goal: formatAmount(nextGoal[1]), date: formatDateLong(nextGoal[0]), projected: formatAmount(trend.at(nextGoal[0])) })}`
      : ''

    return {
      subtitle: recordsUntil(table, new Date(last[0]).toISOString().slice(0, 10)),
      summary:
        t('charts.trend.a11y', {
          currency: currencyLabel(),
          count: points.length,
          from: formatDateLong(points[0][0]),
          to: formatDateLong(last[0]),
          last: formatAmount(last[1]),
          perYear: formatAmount(perYear),
        }) + goalText,
      option: trendOption(points, trend, goals, { plan, from: Math.min(...dates), to: Math.max(...dates) }),
      height: 380,
      table: {
        columns: [t('chart.date'), t('chart.wealth'), t('charts.trend.trend'), t('charts.trend.goal')],
        numeric: [false, true, true, true],
        rows: [...points.map(([ts, value]) => ({ ts, value, goal: false })), ...allGoals.map(([ts, value]) => ({ ts, value, goal: true }))]
          .sort((a, b) => b.ts - a.ts)
          .map(({ ts, value, goal }) => [
            formatDateNumeric(ts),
            goal ? '' : formatAmount(value),
            formatAmount(trend.at(ts)),
            goal ? formatAmount(value) : '',
          ]),
      },
      note:
        t('charts.trend.note', { column: valueColumn, perYear: formatAmount(perYear) }) +
        (goals.length ? ` ${t('charts.trend.goalCount', { count: goals.length }, goals.length)}` : '') +
        (plan ? ` ${t('charts.trend.goalProfile')}` : '') +
        goalText,
    }
  },
}
