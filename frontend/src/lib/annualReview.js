// Page « Annual review » (/charts/annual-review) : le bilan chiffré d'une année civile. Fonctions pures, testables sans
// navigateur (tests/annualReview.test.js). Les mêmes calculs que Performance (lib/returns.js), sur l'année choisie :
//
// - départ : le relevé qui clôt l'année d'avant (daté du 16 décembre au 15 janvier : monthClosings de lib/dates.js), à
//   défaut le dernier d'avant ;
// - arrivée : le relevé qui clôt l'année ; pour l'année en cours, tes positions actuelles (mois prochain du serveur),
//   à la date des positions ;
// - patrimoine au départ et à l'arrivée : net (comme Performance), brut (tes actifs) et financier (net, sans le
//   patrimoine d'usage : résidence, voiture… ; lib/usageWealth.js) ;
// - pont de l'année : départ + versements − retraits − impôts + gain de tes placements = arrivée, en net. Versements,
//   retraits et impôts : les lignes de inout datées après le départ, jusqu'à l'arrivée (colonnes In, Out, Tax) ;
// - performance (TWR), rendement annuel (IRR) et perte maximale de l'année : computeReturns de lib/returns.js.

import { findColumn, requireColumns, rowsOf, toNumber } from './aggregate.js'
import { amountTotals } from './amounts.js'
import { recordRows } from './charts/flowData.js'
import { usageFlowTest } from './flowWealth.js'
import { computeReturns, periodPoints, readFlows, readWealth } from './returns.js'
import { splitUsage } from './usageWealth.js'

const text = (value) => String(value ?? '').trim()

/** Années civiles qui ont un relevé de patrimoine, de la plus récente à la plus ancienne ("2026", "2025"…). */
export function reviewYears(points) {
  return [...new Set((points ?? []).map((point) => point.key.slice(0, 4)))].sort().reverse()
}

/**
 * Année proposée à l'ouverture : la dernière année terminée qui a un relevé et un point de départ (le bilan d'une année
 * se fait une fois l'année finie), sinon la plus récente.
 */
export function defaultYear(years, points, todayIso) {
  const thisYear = todayIso.slice(0, 4)
  const hasStart = (year) => (points ?? []).some((point) => point.key < `${year}-01`)
  return years.find((year) => year < thisYear && hasStart(year)) ?? years[0] ?? ''
}

/**
 * Lignes de positions (objectifs écartés) du relevé de la date `iso`, même étalé sur plusieurs jours (recordRows, comme
 * readWealth) ; positions actuelles à leur date de relevé.
 */
export const rowsAt = (history, iso) => recordReader(history)(iso)

/** Le même pour plusieurs relevés, sans relire toute la table à chaque fois : (date) -> lignes. */
export function recordReader(history) {
  const cols = requireColumns(history, { date: ['Date'] })
  const labels = [findColumn(history.columns, ['Asset']), findColumn(history.columns, ['Instrument'])].filter(Boolean)
  const positions = rowsOf(history).filter((row) => labels.some((column) => text(row[column])))
  const projection = history?.projection?.rows && history.projection.source_date ? history.projection : null
  const isCurrent = (row) => Boolean(projection) && row[cols.date] === projection.date
  const current = positions.filter(isCurrent)
  const records = new Map()
  for (const row of recordRows(positions.filter((item) => !isCurrent(item)), cols.date)) {
    if (!records.has(row[cols.date])) records.set(row[cols.date], [])
    records.get(row[cols.date]).push(row)
  }
  return (iso) => (current.length && iso === projection?.source_date ? current : (records.get(iso) ?? []))
}

/**
 * Patrimoine brut, net et financier à une date de relevé (financier : null sans colonne Sub Asset). Le patrimoine
 * d'usage se reconnaît d'après tout history : un ancien relevé sans Sub Asset suit les relevés suivants (usageTest).
 */
export function wealthAt(history, iso, usageNames = []) {
  const table = { ...history, rows: rowsAt(history, iso) }
  const { assets, debts } = amountTotals(table)
  const split = splitUsage(table, usageNames, 'net', history)
  return { gross: assets, net: assets + debts, financial: split ? split.financial : null }
}

/**
 * Versements, retraits et impôts de inout entre `fromIso` (exclu) et `toIso` (inclus), en valeurs positives. Si inout dit
 * à quel patrimoine va chaque ligne (colonne Wealth, lib/flowWealth.js), `split` : les mêmes sommes pour 'financial' et
 * 'usage'.
 */
export function yearFlows(inout, fromIso, toIso) {
  if (!inout) return null
  const cols = requireColumns(inout, { date: ['Date'], inflow: ['In'], outflow: ['Out'] })
  const tax = findColumn(inout.columns, ['Tax'])
  const isUsage = usageFlowTest(inout)
  const empty = () => ({ inflows: 0, outflows: 0, taxes: 0 })
  const split = isUsage ? { financial: empty(), usage: empty() } : null
  const sums = { ...empty(), count: 0, ...(split && { split }) }
  for (const row of rowsOf(inout)) {
    const iso = row[cols.date]
    if (!iso || iso <= fromIso || iso > toIso) continue
    const inflow = toNumber(row[cols.inflow])
    const outflow = Math.abs(toNumber(row[cols.outflow]))
    const paid = tax ? Math.abs(toNumber(row[tax])) : 0
    if (!inflow && !outflow && !paid) continue
    for (const target of [sums, split?.[isUsage?.(row) ? 'usage' : 'financial']]) {
      if (!target) continue
      target.inflows += inflow
      target.outflows += outflow
      target.taxes += paid
    }
    sums.count += 1
  }
  return sums
}

/** Versements nets (yearFlows) de chaque patrimoine : { financial, usage }, ou null si inout ne les distingue pas. */
export function netSplit(flows) {
  if (!flows?.split) return null
  const net = (side) => side.inflows - side.outflows - side.taxes
  return { financial: net(flows.split.financial), usage: net(flows.split.usage) }
}

/**
 * Bilan d'une période, du premier au dernier des points `points` (readWealth de lib/returns.js), pour Annual review et
 * Month review (lib/monthReview.js) : { start, end, dates, wealth: { start, end }, flowsKnown, flows, gain, change,
 * steps, returns }. `history` : avec les positions actuelles (projection) ; `inout` facultative (null : versements et
 * gain ne sont pas séparés) ; `usageNames` : sous-types du patrimoine d'usage (profil).
 * `dates` : les relevés de la période, du départ à l'arrivée (frais de l'année : lib/fees.js).
 * `steps` : barres du pont (components/MonthBridge.vue) : in, out, tax, gain, puis change (la variation) ; `split` d'une
 * barre in, out ou tax : sa part financière et sa part d'usage, si inout les distingue.
 */
export function periodReview(history, inout, points, usageNames = []) {
  const start = points[0]
  const end = points[points.length - 1]
  const change = end.value - start.value

  let flowsList = null
  try {
    flowsList = inout ? readFlows(inout) : null
  } catch {
    flowsList = null // colonnes manquantes : versements non séparés, la page le dit
  }
  const returns = computeReturns(points, flowsList ?? [])
  const flows = flowsList ? yearFlows(inout, start.iso, end.iso) : null
  const gain = flows ? change - flows.inflows + flows.outflows + flows.taxes : change

  let running = 0
  const splitOf = (name, sign) =>
    flows.split && { split: { financial: sign * flows.split.financial[name], usage: sign * flows.split.usage[name] } }
  const parts = flows
    ? [
        { key: 'in', amount: flows.inflows, ...splitOf('inflows', 1) },
        { key: 'out', amount: -flows.outflows, ...splitOf('outflows', -1) },
        { key: 'tax', amount: -flows.taxes, ...splitOf('taxes', -1) },
        { key: 'gain', amount: gain },
      ].filter((part) => part.key === 'gain' || part.amount !== 0)
    : []
  const steps = parts.map((part) => {
    const step = { ...part, from: running, to: running + part.amount }
    running = step.to
    return step
  })
  steps.push({ key: 'change', amount: change, from: 0, to: change })

  return {
    start: { iso: start.iso, key: start.key, value: start.value },
    end: { iso: end.iso, key: end.key, value: end.value },
    dates: points.map((point) => point.iso),
    wealth: { start: wealthAt(history, start.iso, usageNames), end: wealthAt(history, end.iso, usageNames) },
    flowsKnown: Boolean(flows),
    flows,
    gain,
    change,
    steps,
    returns,
  }
}

/**
 * Bilan de l'année `year` ("2025") : { year, complete, ...periodReview }, ou null sans relevé dans l'année ou sans point
 * de départ.
 */
export function annualReview(history, inout, year, usageNames = []) {
  if (!history || !year) return null
  const { points } = readWealth(history)
  const inYear = periodPoints(points, `${year}-01`, `${year}-12`)
  if (inYear.length < 2 || inYear[0].key >= `${year}-01`) return null // aucun relevé ne clôt l'année d'avant
  return { year, complete: inYear[inYear.length - 1].key === `${year}-12`, ...periodReview(history, inout, inYear, usageNames) }
}
