// Month review : les alertes du mois choisi (components/MonthReviewAlerts.vue). Fonctions pures, testées dans
// tests/monthReviewAlerts.test.js. Mêmes en-têtes que les alertes de Snapshot (lib/monthAlerts.js) et d'Annual review :
//
// fix: gap          des relevés manquent : le bilan couvre plusieurs mois ;
//      suspect      une ligne disparue, apparue ou qui saute sans explication (suspectLines de lib/recordCompare.js) ;
//      contribution aucun versement dans inout ce mois-là, alors qu'il y en a presque tous les mois ;
//      frozen       un ticker au même prix exactement qu'au relevé d'avant, alors que son prix bouge d'habitude.
// warn: move        un sous-type qui a bougé deux fois plus que d'habitude ;
//       drop        un ticker qui passe 20 % sous son plus haut : seulement le mois où il franchit ce seuil ;
//       worst       le pire mois depuis un an ou plus.
// info: best        le meilleur mois depuis un an ou plus ;
//       milestone   le patrimoine net dépasse un montant rond pour la première fois.
//
// Une alerte ne regarde que ce qui était connu à la fin du mois : elle reste la même quand d'autres mois s'ajoutent.
// Écartées, parce qu'elles reviendraient presque chaque mois : nouveau record de patrimoine, sous-type qui explique la
// moitié du mois, écart à la cible, concentration.

import { findColumn, rowsOf, toNumber } from './aggregate.js'
import { recordReader } from './annualReview.js'
import { monthKey, monthsBetween } from './dates.js'
import { comparedLines, lineKeys } from './monthReview.js'
import { MOVE_LIMITS } from './priceMoves.js'
import { LINE_LIMITS } from './recordCompare.js'
import { readWealth } from './returns.js'

export const REVIEW_LIMITS = {
  minimum: 0.005, // mouvement au moins, en part du patrimoine financier
  ratio: MOVE_LIMITS.ratio, // fois le mouvement habituel d'un mois…
  known: MOVE_LIMITS.months, // …d'après ce nombre de mois au moins
  drop: MOVE_LIMITS.drop, // sous le plus haut
  year: 12, // pire ou meilleur mois : depuis ce nombre de mois au moins
  contributions: { months: 6, least: 5 }, // versements notés 5 des 6 mois d'avant
  frozen: { months: 12, least: 3, share: 0.75 }, // prix qui a bougé 3 fois sur 4 dans l'année d'avant
}
const SAME_PRICE = 1e-5 // variation en dessous de laquelle le prix est le même (arrondis des montants)
const PER_KIND = 3

/** Prix de chaque sous-type ou ticker : Map clé -> { price: variation, jump: vrai si une ligne a un prix suspect }. */
function pricesBy(lines, keyOf) {
  const sums = new Map()
  for (const line of lines) {
    if (line.priceRatio === null) continue
    const entry = sums.get(keyOf(line)) ?? { gain: 0, base: 0, jump: false }
    entry.gain += line.gain
    entry.base += line.before
    entry.jump ||= line.priceRatio >= LINE_LIMITS.price || line.priceRatio <= 1 / LINE_LIMITS.price
    sums.set(keyOf(line), entry)
  }
  return new Map([...sums].map(([key, { gain, base, jump }]) => [key, { price: gain / base, jump }]))
}

const trails = new WeakMap() // history -> ses mois : le même calcul sert à tous les mois consultés

/** Tous les mois de history : [{ key, from, iso, months, groups, tickers }], prix d'un relevé à l'autre. */
export function monthTrail(history) {
  const known = trails.get(history)
  if (known) return known
  const { points } = readWealth(history)
  const { groupKey, tickerKey } = lineKeys(history)
  const read = recordReader(history)
  const trail = points.slice(1).map((end, i) => {
    const lines = comparedLines(history, points[i].iso, end.iso, read)
    return {
      key: end.key,
      from: points[i].iso,
      iso: end.iso,
      months: monthsBetween(`${points[i].key}-01`, `${end.key}-01`),
      groups: pricesBy(lines, groupKey),
      tickers: pricesBy(lines, tickerKey),
    }
  })
  trails.set(history, trail)
  return trail
}

/** Mouvement habituel d'un sous-type (moyenne quadratique des mois d'avant), ou null s'il n'est pas assez connu. */
function usualMove(earlier, key) {
  const moves = earlier.filter((month) => month.months === 1).flatMap((month) => {
    const known = month.groups.get(key)
    return known && !known.jump ? [known.price] : []
  })
  return moves.length >= REVIEW_LIMITS.known ? Math.sqrt(moves.reduce((sum, move) => sum + move * move, 0) / moves.length) : null
}

/**
 * Ticker qui passe 20 % sous son plus haut dans le dernier mois de `trail` : { change, high (date) }, sinon null. Une
 * fois signalé, il ne l'est de nouveau qu'après être remonté à moins de 10 % de son plus haut. L'indice repart quand le
 * ticker n'est plus détenu ou quand un prix est suspect.
 */
function newDrop(trail, key) {
  let [level, high, under] = [1, null, false]
  let found = null
  for (const month of trail) {
    const known = month.tickers.get(key)
    found = null
    if (!known || known.jump) {
      ;[level, high, under] = [1, null, false]
      continue
    }
    high ??= { level: 1, iso: month.from }
    level *= 1 + known.price
    if (level > high.level) high = { level, iso: month.iso }
    const change = level / high.level - 1
    const was = under
    under = change <= -(was ? REVIEW_LIMITS.drop / 2 : REVIEW_LIMITS.drop)
    if (under && !was) found = { change, high: high.iso }
  }
  return found
}

/** Vrai si le prix du ticker n'a pas bougé du mois, alors qu'il bouge d'habitude (une SCPI garde le sien des mois). */
function isFrozen(earlier, month, key) {
  const now = month.tickers.get(key)
  if (!now || Math.abs(now.price) > SAME_PRICE) return false
  const { months, least, share } = REVIEW_LIMITS.frozen
  const before = earlier.slice(-months).flatMap((item) => item.tickers.get(key) ?? [])
  return before.length >= least && before.filter((item) => Math.abs(item.price) > SAME_PRICE).length >= before.length * share
}

/** Vrai si inout n'a aucun versement dans le mois `key`, alors que 5 des 6 mois d'avant en ont un. */
function missesContribution(inout, key) {
  const date = findColumn(inout?.columns ?? [], ['Date'])
  const inflow = findColumn(inout?.columns ?? [], ['In'])
  if (!date || !inflow) return false
  const paid = new Set(rowsOf(inout).filter((row) => row[date] && toNumber(row[inflow]) > 0).map((row) => monthKey(row[date])))
  const { months, least } = REVIEW_LIMITS.contributions
  return !paid.has(key) && [...paid].filter((month) => month < key && monthsBetween(`${month}-01`, `${key}-01`) <= months).length >= least
}

/**
 * Pire (`sign` −1) ou meilleur (`sign` 1) mois depuis un an au moins : { rate, since, count }, sinon null. `since` : le
 * mois d'avant qui a fait pire ou mieux ('' si aucun) ; `count` : mois comparés, celui-ci compris.
 */
function extremeMonth({ rate, earlier }, sign) {
  if (rate * sign <= 0) return null
  let i = earlier.length - 1
  while (i >= 0 && earlier[i].rate * sign < rate * sign) i -= 1
  const count = earlier.length - i
  return count > REVIEW_LIMITS.year ? { rate, since: earlier[i]?.key ?? '', count } : null
}

/** Dernier montant rond sous `value` : tous les 5 000 de 10 000 à 50 000, puis tous les 10 000 jusqu'à 100 000, etc. */
export function roundBelow(value) {
  const power = 10 ** Math.floor(Math.log10(value))
  const step = value < 5 * power ? power / 2 : power
  return Math.floor(value / step) * step
}

/**
 * Alertes du mois : [{ key, id, tag, ... }], rangées par en-tête (fix, warn, info). `review` : monthReview de
 * lib/monthReview.js ; `history` et `inout` : les tables qui l'ont construit ; `today` : AAAA-MM-JJ.
 */
export function reviewAlerts(review, history, inout, today = '') {
  if (!review) return []
  const alerts = []
  const add = (key, tag, data = {}, id = key) => alerts.push({ key, id, tag, ...data })
  const { key, suspects, performance, financial, end } = review
  const trail = monthTrail(history)
  const position = trail.findIndex((month) => month.key === key)
  const month = trail[position]
  if (!month) return []
  const earlier = trail.slice(0, position)
  const minimum = financial.amount * REVIEW_LIMITS.minimum
  const tickers = financial.groups.flatMap((group) => group.tickers)

  if (review.months > 1) add('gap', 'fix', { count: review.months })
  for (const line of suspects) add('suspect', 'fix', { line }, `suspect:${line.key}`)
  // Le mois en cours n'est pas fini : son versement peut encore arriver
  if (today.slice(0, 7) > key && missesContribution(inout, key)) add('contribution', 'fix')
  const frozen = tickers.filter((item) => item.ticker && !item.cash && item.after >= minimum && isFrozen(earlier, month, item.key))
  if (frozen.length) add('frozen', 'fix', { names: frozen.map((item) => item.label) })

  const moves = financial.groups.flatMap((group) => {
    const usual = month.groups.get(group.key)?.jump ? null : usualMove(earlier, group.key)
    const ratio = usual && group.price !== null ? Math.abs(group.price) / (usual * Math.sqrt(review.months)) : 0
    return ratio >= REVIEW_LIMITS.ratio && Math.abs(group.gain) >= minimum ? [{ key: group.key, label: group.label, change: group.price, ratio, usual }] : []
  })
  moves.sort((a, b) => b.ratio - a.ratio)
  for (const move of moves.slice(0, PER_KIND)) add('move', 'warn', { move }, `move:${move.key}`)

  const drops = tickers.flatMap((item) => {
    const drop = item.after > 0 ? newDrop([...earlier, month], item.key) : null
    const loss = drop ? item.after / (1 + drop.change) - item.after : 0
    return drop && loss >= minimum ? [{ key: item.key, label: item.label, loss, ...drop }] : []
  })
  drops.sort((a, b) => b.loss - a.loss)
  for (const drop of drops.slice(0, PER_KIND)) add('drop', 'warn', { drop }, `drop:${drop.key}`)

  // Chiffres faussés par une ligne à corriger : l'alerte fix: passe d'abord
  const wrongPrice = suspects.some((line) => line.kind === 'price')
  const compared = performance && review.months === 1 && !wrongPrice && (performance.scope === 'financial' || (review.flowsKnown && !suspects.length))
  const [worst, best] = compared ? [extremeMonth(performance, -1), extremeMonth(performance, 1)] : [null, null]
  if (worst) add('worst', 'warn', worst)
  if (best) add('best', 'info', best)

  const before = readWealth(history).points.filter((point) => point.key < key)
  const milestone = end.value > 0 ? roundBelow(end.value) : 0
  if (milestone && !wrongPrice && before.every((point) => point.value < milestone)) add('milestone', 'info', { amount: milestone })

  return alerts
}
