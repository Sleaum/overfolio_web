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
// - Montant : ce que la variation a fait gagner ou perdre (montant actuel − montant au prix de départ), écrit sous le
//   nom de chaque groupe, une ligne par période, dans la couleur de sa barre. Le « Total » (dernière colonne) additionne
//   tous les groupes : sa variation est celle de l'ensemble des placements cotés, pondérée par les montants.
// - Période « 1 jour » : la variation du jour lue chez Yahoo Finance quand la ligne a un symbole (`day_changes` de la
//   réponse, backend/wealth/day_changes.py), comme sur TradingView : dernier cours comparé à la clôture de la séance
//   d'avant, dans la devise de cotation. Les autres lignes gardent le calcul ci-dessus ; la note dit lesquelles.

import { DataError } from '../aggregate.js'
import { isoToTimestamp } from '../dates.js'
import { baseOption, categoryAxis, legendTop, tooltipBox, tooltipHtml, valueAxis } from '../chartTheme.js'
import { axisPercent, capitalize, formatAmount, formatAmountChange, formatDateLong, formatDateTime } from '../format.js'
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

/** Groupe d'un placement ({ asset, subAsset, instrument }) : son sous-type, et pour un ETF son instrument. */
export function groupOf(line) {
  const sub = line.subAsset || line.asset
  // « ETF MSCI World » et non « ETF ETF MSCI World » quand le nom de l'instrument commence déjà par ETF
  const named = /^etf\b/i.test(String(line.instrument).trim())
  if (lower(sub) === 'etf') return { key: `etf|${lower(line.instrument)}`, label: named ? line.instrument : `ETF ${line.instrument}` }
  return { key: lower(sub), label: capitalize(sub) }
}

/** Variation en % et en montant (gain ou perte) de chaque période : { changes: [pct | null], gains: [montant | null] }. */
function changesOf(sums) {
  return {
    changes: sums.map((sum) => (sum.then > 0 ? (sum.now / sum.then - 1) * 100 : null)),
    gains: sums.map((sum) => (sum.then > 0 ? sum.now - sum.then : null)),
  }
}

/** Gain ou perte avec son signe : "+1 234 €", "-567 €" (masqué par Privacy, comme tout montant). */
const signedAmount = formatAmountChange

/**
 * Variation par groupe et par période : { latest, groups: [{ key, label, amount, changes: [pct | null],
 * gains: [montant | null] }], total: { amount, changes, gains } | null (tous les groupes additionnés),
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
    const amount = Math.max(...group.sums.map((sum) => sum.now))
    return { key: group.key, label: group.label, amount, ...changesOf(group.sums) }
  })
  list.sort((a, b) => b.amount - a.amount)
  // Total de chaque période : tous les groupes additionnés
  const sums = periods.map((_, index) =>
    [...groups.values()].reduce(
      (total, group) => ({ now: total.now + group.sums[index].now, then: total.then + group.sums[index].then }),
      { now: 0, then: 0 },
    ),
  )
  const total = list.length ? { ...changesOf(sums), amount: Math.max(0, ...sums.map((sum) => sum.now)) } : null
  return { latest, groups: list, total, missing, estimated, yahoo: yahoo?.count ? yahoo : null }
}

/** Nom d'une période dans la légende : « 1 jour », ou « 1 jour (estimé) » si son départ est estimé. */
export const periodName = (days, estimate) =>
  estimate ? t('subAssetPerformance.estimatedName', { period: daysLabel(days) }) : daysLabel(days)

/**
 * `total` (facultatif) : colonne « Total » ajoutée après les groupes. Sous le nom de chaque colonne, le gain ou la
 * perte de chaque période, dans la couleur de sa barre.
 */
export function performanceOption(groups, periods, estimated = [], total = null) {
  const up = blues(periods.length)
  const down = reds(periods.length)
  const names = periods.map((days, i) => periodName(days, estimated[i]))
  const columns = total ? [...groups, { key: '__total', label: t('subAssetPerformance.total'), ...total }] : groups
  // Styles du texte sous le nom : un par période et par sens (hausse, baisse)
  const rich = { name: {} }
  periods.forEach((_, i) => {
    rich[`up${i}`] = { color: up[i], fontSize: 11, lineHeight: 15 }
    rich[`down${i}`] = { color: down[i], fontSize: 11, lineHeight: 15 }
  })
  rich.total = { fontWeight: 'bold' }
  return {
    ...baseOption(),
    grid: { left: 4, right: 8, top: total ? 64 : 40, bottom: 8, containLabel: true },
    // Légende : sous le nom de chaque période, son total (tous les sous-types) en % et en montant
    legend: total
      ? {
          ...legendTop(names),
          formatter: (name) => {
            const i = names.indexOf(name)
            const pct = total.changes[i]
            if (pct === null || pct === undefined) return name
            return `${name}\n{total|${t('subAssetPerformance.totalLine', { pct: signedPercent(pct), amount: signedAmount(total.gains[i]) })}}`
          },
          textStyle: { ...legendTop(names).textStyle, lineHeight: 18, rich: { total: { fontWeight: 'bold', fontSize: 13, lineHeight: 18 } } },
        }
      : legendTop(names),
    tooltip: tooltipBox({
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const group = columns[[].concat(params)[0]?.dataIndex]
        if (!group) return ''
        return tooltipHtml(
          group.label,
          group.changes.map((pct, i) => ({
            color: pct !== null && pct < 0 ? down[i] : up[i],
            label: names[i],
            value: pct === null ? t('subAssetPerformance.noPrice') : `${signedPercent(pct)} · ${signedAmount(group.gains[i])}`,
          })),
        )
      },
    }),
    xAxis: categoryAxis(
      columns.map((group) => group.key),
      {
        axisLabel: {
          ...categoryAxis([]).axisLabel,
          hideOverlap: false,
          interval: 0,
          lineHeight: 16,
          rich,
          // Nom, puis une ligne par période : « +1 234 € » dans la couleur de la barre
          formatter: (key) => {
            const group = columns.find((column) => column.key === key)
            if (!group) return ''
            const name = group.key === '__total' ? `{total|${group.label}}` : group.label
            const lines = group.gains.map((gain, i) => (gain === null ? `{up${i}|–}` : `{${gain < 0 ? 'down' : 'up'}${i}|${signedAmount(gain)}}`))
            return [name, ...lines].join('\n')
          },
        },
      },
    ),
    yAxis: valueAxis(axisPercent),
    series: periods.map((days, i) => ({
      name: names[i],
      type: 'bar',
      color: up[i],
      barMaxWidth: 18,
      barGap: '12%',
      barCategoryGap: '30%',
      data: columns.map((group) => {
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
  // Sur téléphone, barres couchées (lib/phoneLayout.js) : une ligne par sous-type, son nom puis une ligne par période
  get phone() {
    return { horizontal: true, rowHeight: 28 + 16 * performanceDays.value.length }
  },
  get explain() {
    return tList('subAssetPerformance.explain')
  },
  get source() {
    return t('subAssetPerformance.source')
  },

  build(table) {
    const periods = performanceDays.value
    const { latest, groups, total, missing, estimated, yahoo } = performanceByGroup(table, periods)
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
        groups: [...groups, { label: t('subAssetPerformance.total'), ...total }]
          .map(
            (group) =>
              `${group.label} ${group.changes
                .map((pct, i) => `${names[i]} ${pct === null ? '–' : `${signedPercent(pct)} (${signedAmount(group.gains[i])})`}`)
                .join(', ')}`,
          )
          .join(' ; '),
      }),
      option: performanceOption(groups, periods, estimated, total),
      // Plus haut avec plusieurs périodes : une ligne de montant par période sous chaque nom
      height: 380 + 16 * periods.length,
      table: {
        columns: [
          t('subAssetPerformance.group'),
          t('chart.amount'),
          ...names.flatMap((name) => [name, t('subAssetPerformance.gainColumn', { period: name })]),
        ],
        numeric: [false, true, ...names.flatMap(() => [true, true])],
        rows: [...groups, { label: t('subAssetPerformance.total'), ...total }].map((group) => [
          group.label,
          formatAmount(group.amount),
          ...group.changes.flatMap((pct, i) =>
            pct === null ? ['–', '–'] : [signedPercent(pct), signedAmount(group.gains[i])],
          ),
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
        // Départ estimé : entre quels prix connus (le pourquoi est dans l'explication du graphique, « Comment lire »)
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
        ...missing.map(([days, list]) => t('subAssetPerformance.missing', { period: daysLabel(days), names: list.join(', ') }, list.length)),
      ].join(' '),
    }
  },
}
