// Snapshot : variation du prix de chaque sous-type de placement (stock, bitcoin, gold, ETF…) sur les périodes choisies,
// en jours (lib/performanceWindows.js : 30, 90 et 365 par défaut).
//
// - Même calcul que Volatility (priceChanges de volatility.js) : prix actuels (positions de portfolio, à leur date)
//   comparés à ceux du même placement N jours plus tôt : le prix gardé ce jour-là par le serveur à la synchronisation
//   (backend/wealth/daily.py), sinon une estimation entre les deux prix connus qui encadrent ce jour (relevés de history,
//   prix gardés). Une période dont le départ est estimé entre deux prix distants de plus de la moitié de la période
//   porte « (estimé) » dans la légende, et la note dit entre quels jours ; les placements sans cours (liquidités, immobilier, biens, objets) sont écartés.
// - Regroupement par « Sub Asset » ; les ETF sont séparés par instrument (ETF msci world, ETF dbmfe…).
// - Variation d'un groupe = variation de sa valeur à quantités constantes (celles d'aujourd'hui) :
//   somme des montants actuels ÷ somme des montants au prix de départ − 1. Les achats et ventes ne comptent pas.
// - Un placement sans prix de départ (acheté depuis) ne compte pas pour cette période ; il est nommé dans la note.
// - Période « 1 jour » : la variation du jour lue chez Yahoo Finance quand la ligne a un symbole (`day_changes` de la
//   réponse, backend/wealth/day_changes.py), comme sur TradingView : dernier cours comparé à la clôture de la séance
//   d'avant, dans la devise de cotation. Les autres lignes gardent le calcul ci-dessus ; la note dit lesquelles.

import { DataError } from '../aggregate.js'
import { isoToTimestamp } from '../dates.js'
import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, capitalize, formatAmount, formatDateLong, formatDateTime } from '../format.js'
import { blues, reds } from '../palette.js'
import { daysBefore, priceChanges } from './volatility.js'
import { signedPercent } from './flowData.js'
import { performanceDays, performanceWindows } from '../performanceWindows.js'
import { t, tList } from '../../i18n/index.js'

const lower = (text) => String(text ?? '').trim().toLowerCase()

/** Jours entre les deux prix connus qui encadrent un départ estimé. */
const gapDays = (pair) => Math.round((isoToTimestamp(pair.after) - isoToTimestamp(pair.before)) / 86_400_000)

/** Durée lisible : « 1 jour », « 30 jours ». */
export const daysLabel = (days) => t('subAssetPerformance.days', { count: days }, days)

/** Variation du jour Yahoo Finance utilisable : un nombre, au-dessus de −100 %. */
const usable = (quote) => Boolean(quote) && Number.isFinite(quote.pct) && quote.pct > -100

/** Groupe d'un placement : son sous-type, et pour un ETF son instrument. */
function groupOf(line) {
  const sub = line.subAsset || line.asset
  if (lower(sub) === 'etf') return { key: `etf|${lower(line.instrument)}`, label: `ETF ${line.instrument}` }
  return { key: lower(sub), label: capitalize(sub) }
}

/**
 * Variation par groupe et par période : { latest, groups: [{ key, label, amount, changes: [pct | null] }],
 * missing: [[période, noms]], estimated: [{ before, after } | null] (une entrée par période : prix connus qui encadrent
 * un départ estimé), yahoo: { time, count, others: [noms] } | null (période « 1 jour » : variation du jour de Yahoo
 * Finance) }. Groupes rangés du plus gros montant actuel au plus petit.
 */
export function performanceByGroup(table, periods) {
  const groups = new Map()
  const missing = []
  const estimated = []
  const quotes = table?.day_changes ?? null
  /** @type {{ time: string, count: number, others: string[] } | null} */
  let yahoo = null
  let latest = ''
  periods.forEach((days, index) => {
    const result = priceChanges(table, null, (end) => daysBefore(end, days))
    latest = result.latest || latest
    // « 1 jour » : prix de la veille tiré de la variation du jour Yahoo Finance, quand la ligne en a une ; une ligne
    // sans prix de départ (achetée depuis) est alors comptée aussi. Les autres gardent le prix gardé ou l'estimation
    const daily = days === 1 && quotes ? (yahoo ??= { time: '', count: 0, others: [] }) : null
    const rescued = daily ? result.unpriced.filter((line) => usable(quotes[line.key])) : []
    const stillMissing = result.missing.filter((label) => !rescued.some((line) => line.label === label))
    if (stillMissing.length) missing.push([days, stillMissing])
    const kept = new Map() // relevés des départs estimés gardés (sans variation Yahoo) -> nombre de lignes
    for (const line of [...result.lines, ...rescued]) {
      const quote = daily ? quotes[line.key] : null
      if (usable(quote)) {
        line.before = line.after / (1 + quote.pct / 100)
        daily.count += 1
        if (quote.time > daily.time) daily.time = quote.time
      } else {
        if (daily) daily.others.push(line.name)
        if (line.estimate) {
          const pair = `${line.estimate.before}|${line.estimate.after}`
          kept.set(pair, (kept.get(pair) ?? 0) + 1)
        }
      }
      const { key, label } = groupOf(line)
      const group = groups.get(key) ?? { key, label, amount: 0, sums: periods.map(() => ({ now: 0, then: 0 })) }
      // Montant au prix de départ, à la quantité d'aujourd'hui
      group.sums[index].now += line.amount
      group.sums[index].then += (line.amount * line.before) / line.after
      groups.set(key, group)
    }
    // « Estimé » seulement si les prix connus qui encadrent le départ sont loin l'un de l'autre par rapport à la
    // période : sur 365 jours, un mois d'écart entre deux relevés ne change presque rien ; sur 1 jour, tout.
    // Seules comptent les lignes sans variation Yahoo Finance ; on garde l'encadrement le plus courant
    const top = [...kept].sort((a, b) => b[1] - a[1])[0]?.[0]
    const pair = top ? { before: top.split('|')[0], after: top.split('|')[1] } : null
    estimated.push(pair && gapDays(pair) * 2 > days ? pair : null)
  })
  // Montant actuel d'un groupe : celui de la période qui compare le plus de ses placements
  const list = [...groups.values()].map((group) => {
    const changes = group.sums.map((sum) => (sum.then > 0 ? (sum.now / sum.then - 1) * 100 : null))
    const amount = Math.max(...group.sums.map((sum) => sum.now))
    return { key: group.key, label: group.label, amount, changes }
  })
  list.sort((a, b) => b.amount - a.amount)
  return { latest, groups: list, missing, estimated, yahoo: yahoo?.count ? yahoo : null }
}

/** Nom d'une période dans la légende : « 1 jour », ou « 1 jour (estimé) » si son départ est estimé. */
export const periodName = (days, estimate) =>
  estimate ? t('subAssetPerformance.estimatedName', { period: daysLabel(days) }) : daysLabel(days)

export function performanceOption(groups, periods, estimated = []) {
  const up = blues(periods.length)
  const down = reds(periods.length)
  const names = periods.map((days, i) => periodName(days, estimated[i]))
  return {
    ...baseOption(),
    grid: { left: 4, right: 8, top: 40, bottom: 8, containLabel: true },
    legend: legendTop(names),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const group = groups[[].concat(params)[0]?.dataIndex]
        if (!group) return ''
        return tooltipHtml(
          group.label,
          group.changes.map((pct, i) => ({
            color: pct !== null && pct < 0 ? down[i] : up[i],
            label: names[i],
            value: pct === null ? t('subAssetPerformance.noPrice') : signedPercent(pct),
          })),
        )
      },
    }),
    xAxis: categoryAxis(groups.map((group) => group.label)),
    yAxis: valueAxis(axisPercent),
    series: periods.map((days, i) => ({
      name: names[i],
      type: 'bar',
      color: up[i],
      barMaxWidth: 18,
      barGap: '12%',
      barCategoryGap: '30%',
      data: groups.map((group) => {
        const pct = group.changes[i]
        if (pct === null) return null
        return { value: Number(pct.toFixed(2)), itemStyle: { color: pct < 0 ? down[i] : up[i], borderRadius: pct < 0 ? [0, 0, 3, 3] : [3, 3, 0, 0] } }
      }),
    })),
  }
}

export default {
  slug: 'sub-asset-performance',
  get title() {
    return t('subAssetPerformance.title')
  },
  get summary() {
    return t('subAssetPerformance.summary')
  },
  table: 'history',
  projection: 'positions', // + positions actuelles (portfolio), comptées à leur date : point d'arrivée
  windows: { store: performanceWindows, format: daysLabel, unit: 'days', testid: 'performance-windows' }, // pastilles
  minWidth: 560,
  get explain() {
    return tList('subAssetPerformance.explain')
  },
  get source() {
    return t('subAssetPerformance.source')
  },

  build(table) {
    const periods = performanceDays.value
    const { latest, groups, missing, estimated, yahoo } = performanceByGroup(table, periods)
    if (!latest) return { empty: t('charts.envelopes.noRecord') }
    if (!groups.length) {
      throw new DataError(t('subAssetPerformance.noCommon', { date: formatDateLong(latest) }))
    }
    const names = periods.map((days, i) => periodName(days, estimated[i]))
    const ranges = periods.map(daysLabel)
    return {
      subtitle: t('subAssetPerformance.range', { date: formatDateLong(latest), periods: ranges.join(', ') }),
      summary: t('subAssetPerformance.a11y', {
        date: formatDateLong(latest),
        groups: groups
          .map((group) => `${group.label} ${group.changes.map((pct, i) => `${names[i]} ${pct === null ? '–' : signedPercent(pct)}`).join(', ')}`)
          .join(' ; '),
      }),
      option: performanceOption(groups, periods, estimated),
      height: 380,
      table: {
        columns: [t('subAssetPerformance.group'), t('chart.amount'), ...names],
        numeric: [false, true, ...names.map(() => true)],
        rows: groups.map((group) => [
          group.label,
          formatAmount(group.amount),
          ...group.changes.map((pct) => (pct === null ? '–' : signedPercent(pct))),
        ]),
      },
      note: [
        t('subAssetPerformance.note', { date: formatDateLong(latest) }),
        ...(yahoo
          ? [
              t('subAssetPerformance.yahoo', { period: daysLabel(1), time: formatDateTime(yahoo.time) }),
              ...(yahoo.others.length
                ? [t('subAssetPerformance.yahooOthers', { names: [...new Set(yahoo.others)].join(', ') }, yahoo.others.length)]
                : []),
            ]
          : []),
        // Départ estimé : entre quels prix connus, et pourquoi ça s'améliore avec le temps
        ...periods.flatMap((days, i) =>
          estimated[i]
            ? [
                t('subAssetPerformance.estimatedNote', {
                  period: daysLabel(days),
                  before: formatDateLong(estimated[i].before),
                  after: formatDateLong(estimated[i].after),
                }),
              ]
            : [],
        ),
        ...(estimated.some(Boolean) ? [t('subAssetPerformance.dailyHint')] : []),
        ...missing.map(([days, list]) => t('subAssetPerformance.missing', { period: daysLabel(days), names: list.join(', ') }, list.length)),
      ].join(' '),
    }
  },
}
