// Mouvements de prix qui sortent de l'ordinaire, pour les alertes de Snapshot (lib/monthAlerts.js) et d'Annual review (lib/yearAlerts.js). Fonctions pures,
// testées dans tests/priceMoves.test.js.
//
// - Sur les prix, à quantités égales (celles d'aujourd'hui) : tes achats et tes ventes ne comptent pas, une division de
//   titres non plus (priceHistory de lib/charts/volatility.js : relevés de history et prix gardés à chaque
//   synchronisation, change compris). Les biens sans cours (liquidités, immobilier…) sont écartés.
// - Par groupe, comme « Variation par sous-type » : le sous-type, et chaque ETF à part (groupOf).
// - Indice d'un groupe : d'une date connue à la suivante, la variation de ses lignes qui ont un prix aux deux dates,
//   pondérée par les montants d'aujourd'hui. Une ligne achetée récemment y entre sans créer de saut.

import { isoToTimestamp } from './dates.js'
import { findColumn, toLabel } from './aggregate.js'
import { groupOf } from './charts/subAssetPerformance.js'
import { MAX_GAP_DAYS, priceHistory } from './charts/volatility.js'

const DAY = 86_400_000
const daysBetween = (from, to) => Math.round((isoToTimestamp(to) - isoToTimestamp(from)) / DAY)

export const MOVE_LIMITS = {
  ratio: 2, // fois le mouvement habituel d'un mois
  months: 6, // mois connus au moins, pour savoir ce qui est habituel
  window: { min: 15, target: 30, max: 45 }, // départ : le jour connu le plus proche de 30 jours, jamais une estimation ; 15 à 45, pour qu’un relevé mensuel suffise toujours
  drop: 0.2, // sous le plus haut de l'année
}

/** Indice de prix de plusieurs lignes ([{ quantity, series: [[iso, prix]] }]) : [{ iso, level }], du plus ancien au plus récent. */
export function priceIndex(lines) {
  const dates = [...new Set(lines.flatMap((line) => line.series.map(([iso]) => iso)))].sort()
  // Dernier prix connu de chaque ligne à chaque date, s'il a moins de MAX_GAP_DAYS jours
  const at = lines.map((line) => {
    const prices = new Map(line.series)
    let last = null
    return dates.map((iso) => {
      if (prices.has(iso)) last = { iso, price: prices.get(iso) }
      return last && daysBetween(last.iso, iso) <= MAX_GAP_DAYS ? last.price : null
    })
  })
  let points = []
  dates.forEach((iso, i) => {
    const close = i > 0 && daysBetween(dates[i - 1], iso) <= MAX_GAP_DAYS
    let [before, after] = [0, 0]
    lines.forEach((line, l) => {
      if (!close || at[l][i] === null || at[l][i - 1] === null) return
      before += line.quantity * at[l][i - 1]
      after += line.quantity * at[l][i]
    })
    // Aucune ligne commune aux deux dates (trou dans les relevés) : l'indice repart de là
    if (before > 0) points.push({ iso, level: points[points.length - 1].level * (after / before) })
    else points = [{ iso, level: 1 }]
  })
  return points
}

/** Groupes de placements cotés, avec leurs lignes : { latest, groups: [{ key, label, amount, lines }] }. */
export function priceGroups(table) {
  const { cols, latest, end, seriesOf } = priceHistory(table)
  const asset = findColumn(table.columns, ['Asset'])
  const sub = findColumn(table.columns, ['Sub Asset'])
  const groups = new Map()
  for (const [key, held] of end) {
    const line = {
      asset: asset ? toLabel(held.row[asset], '') : '',
      subAsset: sub ? toLabel(held.row[sub], '') : '',
      instrument: toLabel(held.row[cols.instrument]),
      amount: held.amount,
      quantity: held.quantity,
      series: seriesOf(key),
    }
    const group = groupOf(line)
    const entry = groups.get(group.key) ?? { ...group, amount: 0, lines: [] }
    entry.amount += line.amount
    entry.lines.push(line)
    groups.set(group.key, entry)
  }
  return { latest, groups: [...groups.values()] }
}

/** Mouvement habituel d'un mois (moyenne quadratique des variations mensuelles connues jusqu'à `until`), ou null. */
export function usualMove(points, until) {
  const lastOfMonth = new Map()
  for (const point of points) if (point.iso <= until) lastOfMonth.set(point.iso.slice(0, 7), point)
  const months = [...lastOfMonth.values()]
  const moves = []
  for (let i = 1; i < months.length; i++) {
    if (daysBetween(months[i - 1].iso, months[i].iso) <= MAX_GAP_DAYS) moves.push(months[i].level / months[i - 1].level - 1)
  }
  if (moves.length < MOVE_LIMITS.months) return null
  return Math.sqrt(moves.reduce((sum, move) => sum + move * move, 0) / moves.length)
}

/** Ce que la variation `change` a fait gagner ou perdre sur un montant d'aujourd'hui. */
const gainOf = (amount, change) => amount - amount / (1 + change)

/**
 * Sous-types dont le prix a bougé au moins deux fois plus que d'habitude sur 30 jours environ :
 * [{ key, label, change, days, since, ratio, usual, gain }], du plus inhabituel au moins. Le mois en cours ne compte pas
 * dans l'habitude. `minimum` : gain ou perte au moins, en montant.
 */
export function unusualMoves({ latest, groups }, minimum = 0) {
  const { min, target, max } = MOVE_LIMITS.window
  const found = []
  for (const group of groups) {
    const points = priceIndex(group.lines)
    const end = points[points.length - 1]
    if (end?.iso !== latest) continue
    const start = points
      .map((point) => ({ ...point, days: daysBetween(point.iso, latest) }))
      .filter((point) => point.days >= min && point.days <= max)
      .sort((a, b) => Math.abs(a.days - target) - Math.abs(b.days - target))[0]
    if (!start) continue
    const usual = usualMove(points, start.iso)
    if (!usual) continue
    const change = end.level / start.level - 1
    const ratio = Math.abs(change) / (usual * Math.sqrt(start.days / 30.4))
    const gain = gainOf(group.amount, change)
    if (ratio < MOVE_LIMITS.ratio || Math.abs(gain) < minimum) continue
    found.push({ key: group.key, label: group.label, change, days: start.days, since: start.iso, ratio, usual, gain })
  }
  return found.sort((a, b) => b.ratio - a.ratio)
}

/**
 * Sous-types à 20 % ou plus, à la fin de la période `from` – `to` (dates ISO), sous leur plus haut de la période, puis
 * les lignes dans ce cas quand leur sous-type n'y est pas : [{ key, label, change, high (date), gain }], de la plus
 * grosse perte à la plus petite. Alertes de l'année (lib/yearAlerts.js).
 */
export function bigDrops({ groups }, minimum, { from, to }) {
  const dropOf = (lines) => {
    const points = priceIndex(lines).filter((point) => point.iso >= from && point.iso <= to)
    const end = points[points.length - 1]
    if (!end || daysBetween(end.iso, to) > MAX_GAP_DAYS) return null
    const high = points.reduce((best, point) => (point.level > best.level ? point : best), points[0])
    const change = end.level / high.level - 1
    const gain = gainOf(lines.reduce((sum, line) => sum + line.amount, 0), change)
    return change <= -MOVE_LIMITS.drop && Math.abs(gain) >= minimum ? { change, high: high.iso, gain } : null
  }
  const found = []
  for (const group of groups) {
    const drop = dropOf(group.lines)
    if (drop) {
      found.push({ key: group.key, label: group.label, ...drop })
      continue
    }
    // Un même titre dans deux enveloppes : une seule ligne
    const names = new Map()
    for (const line of group.lines) names.set(line.instrument, [...(names.get(line.instrument) ?? []), line])
    if (names.size < 2) continue
    for (const [name, lines] of names) {
      const own = dropOf(lines)
      if (own) found.push({ key: `${group.key}|${name}`, label: name, ...own })
    }
  }
  return found.sort((a, b) => a.gain - b.gain)
}
