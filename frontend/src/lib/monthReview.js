// Page « Month review » (/charts/month-review) : le bilan d'un mois, le même qu'Annual review (periodReview de
// lib/annualReview.js) entre deux relevés qui se suivent, plus le détail de ce qui a bougé. Fonctions pures, testées dans
// tests/monthReview.test.js.
//
// - départ : le relevé qui clôt le mois d'avant (monthClosings de lib/dates.js : daté du 1er au 15, il clôt le mois
//   précédent) ; arrivée : celui qui clôt le mois, ou tes positions actuelles pour le mois en cours ;
// - détail en net, du plus large au plus fin : patrimoine financier et patrimoine d'usage (usageTest), sous-types
//   (Sub Asset, sinon Asset), puis tickers (sinon instruments), les enveloppes additionnées. Chaque ligne est comparée
//   d'un relevé à l'autre par compareWithRecord (lib/recordCompare.js) : `gain`, ce que le prix a fait gagner ou perdre ;
//   `flow`, le reste (achats, ventes, versements, remboursements). Sans quantité (liquidités, immobilier…), le prix est
//   inconnu : tout est dans `flow` ;
// - ce qui a aidé, ce qui a pesé, et les mouvements : les tickers du patrimoine financier ;
// - performance : celle du financier seul (la même mesure que Performance), sinon de tout le patrimoine.

import { capitalize } from './format.js'
import { findColumn } from './aggregate.js'
import { periodReview, recordReader } from './annualReview.js'
import { monthsBetween } from './dates.js'
import { shortTicker } from './lineKeys.js'
import { compareWithRecord, isCashAsset, suspectLines } from './recordCompare.js'
import { computeReturns, periodPoints, readFlows, readWealth, scopeFlows } from './returns.js'
import { isCurrencyTicker, usageTest } from './usageWealth.js'

const TOP = 3 // lignes au plus de « ce qui a aidé », « ce qui a pesé » et des lignes suspectes
/** Achat ou vente, gain ou perte à retenir : 0,1 % du patrimoine financier au moins. */
export const MIN_MOVE = 0.001
const MIN_SUSPECT = 0.005 // ligne à vérifier : 0,5 %, comme les alertes de Snapshot

const lower = (text) => String(text ?? '').trim().toLowerCase()

/** Mois qui ont un bilan ("2026-11"…), du plus récent au plus ancien : tous les relevés sauf le premier, sans départ. */
export const reviewMonths = (points) =>
  (points ?? [])
    .slice(1)
    .map((point) => point.key)
    .reverse()

/** Vrai si `key` n'est pas fini : son arrivée est tes positions actuelles, qui bougeront encore. */
function isInProgress({ points, current, positionsDate }, key, today) {
  const last = points[points.length - 1]
  return Boolean(current) && last.key === key && last.iso === positionsDate && today.slice(0, 7) <= key
}

/** Somme de lignes comparées : montants, effet du prix (`gain` null si aucune n'a de prix) et sa variation (`price`). */
function tally(lines) {
  const sum = (pick) => lines.reduce((total, line) => total + (pick(line) ?? 0), 0)
  const [before, after] = [sum((line) => line.before), sum((line) => line.after)]
  const priced = lines.filter((line) => line.priceRatio !== null)
  const gain = priced.length ? priced.reduce((total, line) => total + line.gain, 0) : null
  const base = priced.reduce((total, line) => total + line.before, 0)
  return { before, after, change: after - before, gain, flow: after - before - (gain ?? 0), price: gain !== null && base > 0 ? gain / base : null }
}

/** Regroupe des lignes : [{ key, label, …tally, lines }], de la plus grosse variation à la plus petite. */
function groupLines(lines, keyOf, labelOf) {
  const groups = new Map()
  for (const line of lines) groups.set(keyOf(line), [...(groups.get(keyOf(line)) ?? []), line])
  return [...groups]
    .map(([key, list]) => {
      const main = [...list].sort((a, b) => Math.abs(b.after ?? b.before) - Math.abs(a.after ?? a.before))[0]
      return { key, label: labelOf(main), ...tally(list), main, lines: list }
    })
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || Math.abs(b.after) - Math.abs(a.after))
}

/**
 * Lignes d'un relevé à l'autre (compareWithRecord), et de quoi les ranger : `groupKey` (type d'actif et sous-type),
 * `tickerKey` (ticker, sinon instrument) et `tickerOf` (ticker à montrer, sans les devises). Lu par le bilan du mois et,
 * pour tous les mois passés, par ses alertes (lib/monthReviewAlerts.js).
 */
export function comparedLines(history, startIso, endIso, read = recordReader(history)) {
  const at = (iso) => ({ ...history, rows: read(iso) })
  return compareWithRecord(at(endIso), at(startIso), startIso, endIso)
}
export function lineKeys(history) {
  const column = findColumn(history.columns, ['Ticker'])
  const tickerOf = (line) => {
    const ticker = column ? shortTicker(line.row[column]) : ''
    return isCurrencyTicker(ticker) ? '' : ticker
  }
  return {
    tickerOf,
    groupKey: (line) => `${lower(line.asset)}|${lower(line.subAsset)}`,
    tickerKey: (line) => lower(tickerOf(line)) || lower(line.name),
  }
}

/** Un côté du patrimoine : { key, …tally, groups: [{ key, label, asset, …tally, tickers: [{ label, ticker, …tally }] }] }. */
function sideOf(key, lines, { tickerOf, groupKey, tickerKey }) {
  const groups = groupLines(
    lines,
    groupKey,
    (line) => capitalize(line.subAsset || line.asset || line.name),
  )
  const labels = groups.map((group) => lower(group.label))
  return {
    key,
    ...tally(lines),
    groups: groups.map(({ main, lines: own, ...group }) => ({
      ...group,
      // Deux types d'actifs ont ce sous-type (« Euro » en fiat et en real estate) : le type les distingue
      label: labels.filter((label) => label === lower(group.label)).length > 1 ? `${group.label} (${main.asset})` : group.label,
      asset: main.asset,
      tickers: groupLines(own, tickerKey, (line) => line.name).map(({ main: top, lines: rows, ...item }) => ({
        ...item,
        ticker: tickerOf(top),
        cash: isCashAsset(top.asset),
        held: rows.some((line) => line.after !== null),
        known: rows.some((line) => line.before !== null),
      })),
    })),
  }
}

/** Achats, ventes, lignes nouvelles et lignes soldées du patrimoine financier, hors liquidités et dettes. */
function movesOf(tickers, minimum) {
  return tickers
    .filter((item) => !item.cash && item.before >= 0 && item.after >= 0)
    .flatMap((item) => {
      const kind = !item.known ? 'new' : !item.held ? 'gone' : item.gain === null ? '' : item.flow > 0 ? 'buy' : 'sell'
      return kind && Math.abs(item.flow) >= minimum && item.flow ? [{ key: item.key, label: item.label, ticker: item.ticker, kind, amount: item.flow }] : []
    })
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
}

/**
 * Performance du mois `key` parmi tous les mois connus : { scope, rate, rank, count, average, earlier: [{ key, rate }]
 * (les mois d'avant, du plus ancien au plus récent), year: { rate, from } }, ou null. `scope` : 'financial' (mêmes versements que Performance : scopeFlows), sinon 'all'.
 */
function monthPerformance(history, inout, key, usageNames, split) {
  const own = split ? readWealth(history, { scope: 'financial', usageNames }) : null
  let scope = 'all'
  let flows = []
  if (own) {
    let read
    try {
      read = scopeFlows('financial', own, inout)
    } catch {
      read = scopeFlows('financial', own, null) // colonnes de inout manquantes : lu dans history, comme sur Performance
    }
    // 'all' : tous les versements, prêt de la maison compris ; la mesure porte alors sur tout le patrimoine
    if (read.source !== 'all') {
      scope = 'financial'
      flows = read.flows
    }
  }
  const points = scope === 'financial' ? own.points : readWealth(history).points
  if (scope === 'all') {
    try {
      flows = readFlows(inout)
    } catch {
      flows = [] // colonnes manquantes : la page dit que les versements ne sont pas séparés
    }
  }
  const steps = (computeReturns(points, flows)?.steps ?? []).filter((step) => step.rate !== null)
  const step = steps.find((item) => item.key === key)
  if (!step) return null
  const inYear = periodPoints(points, `${key.slice(0, 4)}-01`, key)
  const year = computeReturns(inYear, flows)
  return {
    scope,
    rate: step.rate,
    rank: 1 + steps.filter((item) => item.rate > step.rate).length,
    count: steps.length,
    average: steps.reduce((sum, item) => sum + item.rate, 0) / steps.length,
    earlier: steps.filter((item) => item.key < key).map((item) => ({ key: item.key, rate: item.rate })),
    year: year ? { rate: year.twr, from: inYear[0].iso } : null,
  }
}

/**
 * Bilan du mois `key` ("2026-11") : { key, inProgress, months, ...periodReview, sides, financial, best, worst, moves, suspects,
 * priceGain, rest, performance }, ou null sans relevé ce mois-là ni avant.
 * - `history` : avec les positions actuelles ; `inout` facultative ; `today` : AAAA-MM-JJ ;
 * - `inProgress` : l'arrivée est tes positions actuelles et le mois n'est pas fini ; `months` : mois couverts (plus d'un
 *   quand un relevé manque) ;
 * - `sides` : 'financial' puis 'usage' ; un seul, 'all', si tout est du même côté ou sans colonne Sub Asset ;
 * - `financial` : { amount, groups }, le montant et les sous-types du patrimoine financier (alertes du mois) ;
 * - `priceGain` : ce que les prix ont fait gagner ou perdre, toutes lignes ; `rest` : le reste du gain de tes placements
 *   (intérêts, dividendes, loyers, frais…), null sans inout.
 */
export function monthReview(history, inout, key, usageNames = [], today = '') {
  if (!history || !key) return null
  const wealth = readWealth(history)
  const pair = periodPoints(wealth.points, key, key)
  if (pair.length < 2) return null
  const review = periodReview(history, inout, pair, usageNames)
  const { start, end } = review

  const lines = comparedLines(history, start.iso, end.iso)
  const hasSubtypes = Boolean(findColumn(history.columns, ['Sub Asset']))
  const isUsage = hasSubtypes ? usageTest(history, usageNames, history) : () => false
  const usage = lines.filter((line) => isUsage(line.row))
  const financial = lines.filter((line) => !usage.includes(line))
  const split = Boolean(usage.length && financial.length)
  const keys = lineKeys(history)
  const sides = split ? [sideOf('financial', financial, keys), sideOf('usage', usage, keys)] : [sideOf('all', lines, keys)]

  const size = financial.reduce((sum, line) => sum + Math.max(line.after ?? 0, 0), 0)
  const groups = usage.length && !split ? [] : sides[0].groups // sous-types du patrimoine financier
  const tickers = groups.flatMap((group) => group.tickers)
  const gains = tickers.filter((item) => item.gain !== null && Math.abs(item.gain) >= size * MIN_MOVE && item.gain)
  const priceGain = lines.reduce((sum, line) => sum + line.gain, 0)
  const net = review.flows ? review.flows.inflows - review.flows.outflows - review.flows.taxes : null

  return {
    key,
    inProgress: isInProgress(wealth, key, today),
    months: monthsBetween(`${start.key}-01`, `${key}-01`),
    ...review,
    sides,
    financial: { amount: size, groups },
    best: gains.filter((item) => item.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, TOP),
    worst: gains.filter((item) => item.gain < 0).sort((a, b) => a.gain - b.gain).slice(0, TOP),
    moves: movesOf(tickers, size * MIN_MOVE),
    suspects: suspectLines(lines, net, size * MIN_SUSPECT).slice(0, TOP),
    priceGain,
    rest: net === null ? null : review.gain - priceGain,
    performance: monthPerformance(history, inout, key, usageNames, split),
  }
}
