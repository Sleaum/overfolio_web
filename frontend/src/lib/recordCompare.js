// Tes positions d'aujourd'hui comparées, ligne par ligne, au relevé de history qui ouvre le mois, pour les alertes de
// Snapshot (lib/monthAlerts.js) ; et deux relevés qui se suivent, pour Month review (lib/monthReview.js). Fonctions pures, testées dans tests/recordCompare.test.js.
//
// Pour chaque ligne (même instrument, enveloppe, courtier et ticker : lib/lineKeys.js), en net (actif + dette) :
// - `flow` : l'argent mis ou retiré, la même règle que Performance (positionFlows de lib/returns.js) : parts achetées ou
//   vendues au cours d'aujourd'hui ; sans quantité, et pour des liquidités ou une dette, toute la variation du montant ;
// - `gain` : le reste, ce que le prix a fait gagner ou perdre.
// Un virement d'une ligne à l'autre s'annule. La somme des `flow` doit donc être ce que dit inout : ce qui dépasse est
// de l'argent apparu ou disparu sans explication, souvent une erreur de saisie.

import { findColumn, rowsOf, toLabel, toNumber } from './aggregate.js'
import { isoToTimestamp } from './dates.js'
import { lineKeyReader, matchLines } from './lineKeys.js'
import { splitRatio } from './splits.js'

const DAY = 86_400_000
const CASH = new Set(['fiat', 'cash', 'liquidités']) // un livret noté « 1 » en quantité n'a pas de cours
/** Vrai pour des liquidités (type d'actif) : pas de cours, ni achat ni vente. */
export const isCashAsset = (asset) => CASH.has(String(asset ?? '').trim().toLowerCase())
const NEAR_DAYS = 6 // une ligne d'un relevé peut être datée de quelques jours avant ou après les autres

export const LINE_LIMITS = {
  price: 1.5, // prix unitaire multiplié ou divisé par 1,5
  jump: 0.3, // argent mis ou retiré : 30 % de la ligne au moins
  unexplained: 0.5, // et la moitié au moins sans contrepartie ailleurs ni dans inout
}

/** Lignes d'une table : Map(clé -> { row, name, value, quantity }) ; `keep` (facultatif) choisit les lignes d'un relevé. */
function linesOf(table, keyOf, keep = null) {
  const column = (name) => findColumn(table.columns, [name])
  const [asset, sub, instrument, quantity] = ['Asset', 'Sub Asset', 'Instrument', 'Quantity'].map(column)
  const [assets, debts] = ['Assets Master Currency', 'Liabilities Master Currency'].map(column)
  const lines = new Map()
  for (const row of rowsOf(table)) {
    const [type, subAsset, title] = [asset, sub, instrument].map((name) => (name ? toLabel(row[name], '') : ''))
    if (!(type || title) || (keep && !keep(row))) continue
    // Sans instrument, la clé ne dit rien : le type et le sous-type la complètent
    const key = title ? keyOf(row) : `${type}·${subAsset}·${keyOf(row)}`.toLowerCase()
    const line = lines.get(key) ?? { row, asset: type, subAsset, instrument: title, name: title || subAsset || type, value: 0, quantity: 0 }
    line.value += toNumber(assets ? row[assets] : 0) + toNumber(debts ? row[debts] : 0)
    line.quantity += toNumber(quantity ? row[quantity] : 0)
    lines.set(key, line)
  }
  return lines
}

/**
 * Lignes de `portfolio` (positions datées `asOf`) face au relevé `since` de `history` :
 * [{ key, name, asset, subAsset, instrument, row, before, after, flow, gain, priceRatio }] ; `before` ou `after` null
 * quand la ligne n'y est pas ; `priceRatio` : prix unitaire d'aujourd'hui sur celui du relevé, division de titres
 * neutralisée (null sans quantité).
 */
export function compareWithRecord(portfolio, history, since, asOf) {
  const date = findColumn(history?.columns ?? [], ['Date'])
  if (!portfolio || !date || !since) return []
  // Une colonne absente d'une des deux tables ne doit pas empêcher de reconnaître une ligne
  const keyOf = lineKeyReader(portfolio.columns.filter((name) => history.columns.includes(name)))
  const now = linesOf(portfolio, keyOf)
  const distance = (iso) => Math.abs(isoToTimestamp(iso) - isoToTimestamp(since)) / DAY
  const days = [...new Set(rowsOf(history).map((row) => row[date]))]
    .filter((iso) => iso && iso < asOf && distance(iso) <= NEAR_DAYS)
    .sort((a, b) => distance(a) - distance(b))
  const then = new Map()
  for (const iso of days) for (const [key, line] of linesOf(history, keyOf, (row) => row[date] === iso)) if (!then.has(key)) then.set(key, line)

  const matches = matchLines([...now.keys()], [...then.keys()])
  const known = new Set(matches.values())
  const pairs = [...[...now].map(([key, line]) => [key, then.get(matches.get(key)) ?? null, line])]
  for (const [key, line] of then) if (!known.has(key)) pairs.push([key, line, null])

  return pairs
    .map(([key, a, b]) => {
      const { row, name, asset, subAsset, instrument } = b ?? a
      const [before, after] = [a?.value ?? 0, b?.value ?? 0]
      const priced = Boolean(a?.quantity && b?.quantity && a.value > 0 && b.value > 0) && !isCashAsset(asset)
      const split = priced ? splitRatio({ quantity: a.quantity, amount: a.value }, { quantity: b.quantity, amount: b.value }) : 1
      const flow = priced ? ((b.quantity - a.quantity * split) * after) / b.quantity : after - before
      return {
        key,
        row,
        name,
        asset,
        subAsset,
        instrument,
        before: a ? before : null,
        after: b ? after : null,
        flow,
        gain: after - before - flow,
        priceRatio: priced ? ((after / b.quantity) * split) / (before / a.quantity) : null,
      }
    })
    .filter((line) => line.before || line.after)
}

/**
 * Lignes à vérifier : [{ key, name, kind, amount, ratio }], de la plus grosse à la plus petite.
 * - 'price' : prix unitaire multiplié ou divisé par 1,5 (quantité ou montant mal saisi) ;
 * - 'gone' (disparue), 'new' (apparue), 'jump' (montant qui saute) : de l'argent sans contrepartie sur une autre ligne ni
 *   dans inout. `inflow` : versements nets d'inout depuis le relevé, null sans onglet inout (alors seules les lignes
 *   disparues comptent : un montant qui monte peut être un versement).
 */
export function suspectLines(lines, inflow, minimum = 0) {
  const rest = lines.reduce((sum, line) => sum + line.flow, 0) - (inflow ?? 0)
  const found = []
  for (const line of lines) {
    const { key, name, flow, priceRatio: ratio } = line
    if (ratio !== null && (ratio >= LINE_LIMITS.price || ratio <= 1 / LINE_LIMITS.price)) {
      const amount = Math.max(Math.abs(line.before), Math.abs(line.after))
      if (amount >= minimum) found.push({ key, name, kind: 'price', amount, ratio })
      continue
    }
    const kind = line.after === null ? 'gone' : line.before === null ? 'new' : 'jump'
    if (inflow === null && kind !== 'gone') continue
    if (Math.abs(flow) < Math.max(minimum, LINE_LIMITS.jump * Math.abs(line.before ?? 0))) continue
    if (Math.sign(rest) !== Math.sign(flow) || Math.abs(rest) < LINE_LIMITS.unexplained * Math.abs(flow)) continue
    found.push({ key, name, kind, amount: flow, ratio })
  }
  return found.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
}
