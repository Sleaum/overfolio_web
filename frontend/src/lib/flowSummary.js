// Flow : chiffres clés de la période choisie (toute la période, une année, ou des mois). Toujours en net, comme
// Performance (lib/returns.js) et le pont du mois de Snapshot : les mêmes chiffres pour la même période.
// Fonction pure, testée dans tests/flowSummary.test.js.
//
//   patrimoine au début + versements − retraits et impôts + gain de tes placements = patrimoine à la fin
//
// - début : le relevé qui clôt le mois d'avant la période (periodPoints), sinon le premier de la période ;
// - fin : le dernier relevé de la période (le mois prochain tiré de portfolio y est ramené à la date des positions) ;
// - versements, retraits et impôts : les lignes de inout entre les deux (readFlows, computeReturns) ;
// - gain : le reste ; performance : rendement pondéré dans le temps (TWR), versements mis à part.

import { netSplit, yearFlows } from './annualReview.js'
import { computeReturns, periodPoints, readFlows, readWealth } from './returns.js'

/**
 * `period` : { year } (« 2026 ») ou { from, to } (« 2026-03 », « 2026-09 ») ou rien (toute la période).
 * `inout` null : versements inconnus (`flowsKnown` faux), seul l'écart entre le début et la fin est donné.
 * Renvoie null avec moins de deux relevés, sinon
 * { start: { iso, value }, end: { iso, value }, change, flowsKnown, inflows, outflows, netFlows, split, gain, twr } ; `split` : versements
 * nets de chaque patrimoine ({ financial, usage }), null si inout ne les distingue pas (colonne Wealth).
 */
export function flowSummary(history, inout, period = {}) {
  if (!history) return null
  const from = period.year ? `${period.year}-01` : (period.from ?? '')
  const to = period.year ? `${period.year}-12` : (period.to ?? '')
  const points = periodPoints(readWealth(history).points, from, to)
  if (points.length < 2) return null
  const result = computeReturns(points, inout ? readFlows(inout) : [])
  const start = points[0]
  const end = points[points.length - 1]
  return {
    start: { iso: start.iso, value: start.value },
    end: { iso: end.iso, value: end.value },
    change: end.value - start.value,
    flowsKnown: Boolean(inout),
    inflows: result.inflows,
    outflows: result.outflows,
    netFlows: result.netFlows,
    split: netSplit(yearFlows(inout, start.iso, end.iso)),
    gain: result.gain,
    twr: inout ? result.twr : null, // sans inout, la performance compterait les versements comme du gain
  }
}
