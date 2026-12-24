// Annual review : les alertes de l'année choisie. Fonction pure, testée dans tests/yearAlerts.test.js.
// Mêmes en-têtes que les alertes du mois (lib/monthAlerts.js) :
//
// fix: gaps         des mois de l'année sans relevé dans history.
// warn: decline     patrimoine net en baisse sur l'année ;
//       loss        performance (TWR) négative ;
//       drawdown    perte maximale de 10 % ou plus en cours d'année ;
//       withdrawals plus de retraits que de versements ;
//       drop        un sous-type ou une ligne qui finit l'année 20 % ou plus sous son plus haut de l'année.
// info: taxes       les impôts payés dans l'année.

import { isoToTimestamp } from './dates.js'
import { bigDrops, priceGroups } from './priceMoves.js'

export const YEAR_LIMITS = {
  drawdown: 0.1,
  minimum: 0.005, // baisse au moins, en part du patrimoine financier
}
const PER_KIND = 3

/** Mois entre deux clés « 2025-12 » et « 2026-12 ». */
const monthsBetween = (from, to) => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7))

/**
 * [{ key, id, tag, ... }] d'après le bilan de l'année (`review` : annualReview de lib/annualReview.js) et `history`,
 * rangées par en-tête (fix, warn, info).
 */
export function yearAlerts(review, history) {
  if (!review) return []
  const alerts = []
  const add = (key, tag, data = {}, id = key) => alerts.push({ key, id, tag, ...data })
  const { start, end, dates, change, flows, returns, wealth } = review

  // `dates` : un relevé par mois connu, le départ compris
  const gaps = monthsBetween(start.key, end.key) - (dates.length - 1)
  if (gaps > 0) add('gaps', 'fix', { count: gaps })

  if (change < 0) add('decline', 'warn', { change })
  if (returns && returns.twr < 0) add('loss', 'warn', { twr: returns.twr })
  const depth = returns?.maxDrawdown?.depth ?? 0
  if (depth <= -YEAR_LIMITS.drawdown) {
    const { peakIso, troughIso } = returns.maxDrawdown
    add('drawdown', 'warn', { depth, from: peakIso, to: troughIso })
  }
  if (flows && flows.outflows > flows.inflows) add('withdrawals', 'warn', { amount: flows.outflows - flows.inflows })

  let drops = []
  try {
    const minimum = (wealth.end.financial ?? wealth.end.gross) * YEAR_LIMITS.minimum
    if (isoToTimestamp(end.iso) > isoToTimestamp(start.iso)) drops = bigDrops(priceGroups(history), minimum, { from: start.iso, to: end.iso })
  } catch {
    drops = [] // colonnes de prix absentes : pas d'alerte de baisse
  }
  for (const drop of drops.slice(0, PER_KIND)) add('drop', 'warn', { drop }, `drop:${drop.key}`)

  if (flows && flows.taxes > 0) add('taxes', 'info', { amount: flows.taxes })

  return alerts
}
