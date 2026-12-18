// Snapshot : d'où vient la variation du mois (« pont du mois »). Toujours en net, comme Performance : un remboursement
// de prêt fait baisser la dette autant que le compte, ce n'est ni un gain ni une perte.
// Fonctions pures, testables sans navigateur (tests/monthBridge.test.js).
//
//   patrimoine au départ + versements − retraits et impôts + gain de tes placements = patrimoine d'aujourd'hui
//
// - départ : le même relevé que « Ce mois-ci » de Snapshot (periodChanges de lib/snapshot.js) : le dernier relevé de
//   history avant le 1er du mois de la date des positions ;
// - arrivée : ton patrimoine net d'aujourd'hui (table portfolio), à la date des positions ;
// - versements, retraits et impôts : les lignes de inout datées après le départ, jusqu'à la date des positions, lues et
//   réparties comme sur Performance (readFlows et computeReturns de lib/returns.js) ;
// - gain : ce qui reste, arrivée − départ − versements nets (prix, intérêts, dividendes, loyers…).

import { amountTable } from './amounts.js'
import { computeReturns, readFlows } from './returns.js'
import { periodChanges } from './snapshot.js'

/**
 * Pont du mois de la date des positions `asOfIso`, `net` = patrimoine net d'aujourd'hui (portfolio).
 * `inout` null (onglet absent ou pas encore lu) : versements et gain ne sont pas séparés (`flowsKnown` faux).
 * Renvoie null sans relevé de départ utilisable, sinon
 * { start: { iso, value }, end: { iso, value }, change, flowsKnown, inflows, outflows, gain, flowsCount, steps }.
 * `steps` : les barres de la cascade, chacune { key, amount, from, to } (`from` → `to` sur l'échelle des écarts, 0 au
 * départ) ; la dernière, `change`, va de 0 à la variation du mois.
 */
export function monthBridge(history, inout, asOfIso, net) {
  if (!history || !asOfIso || !Number.isFinite(net)) return null
  const month = periodChanges(amountTable(history, 'net'), asOfIso, net).month
  if (!month) return null
  const start = { iso: month.since, key: month.since.slice(0, 7), value: net - month.amount }
  const end = { iso: asOfIso, key: asOfIso.slice(0, 7), value: net }
  const change = end.value - start.value
  const base = { start, end, change, flowsKnown: false, inflows: 0, outflows: 0, gain: change, flowsCount: 0 }
  if (!inout) return { ...base, steps: [{ key: 'change', amount: change, from: 0, to: change }] }

  const result = computeReturns([start, end], readFlows(inout))
  const parts = [
    { key: 'in', amount: result.inflows },
    { key: 'out', amount: -result.outflows },
    { key: 'gain', amount: result.gain },
  ]
  let running = 0
  const steps = parts.map((part) => {
    const step = { ...part, from: running, to: running + part.amount }
    running = step.to
    return step
  })
  steps.push({ key: 'change', amount: change, from: 0, to: change })
  return {
    ...base,
    flowsKnown: true,
    inflows: result.inflows,
    outflows: result.outflows,
    gain: result.gain,
    flowsCount: result.flowsCount,
    steps,
  }
}

/**
 * Position d'une barre de la cascade sur une échelle commune à toutes (0 compris) : { left, width } en % de la largeur.
 * Une barre non nulle garde au moins 0,5 % pour rester visible.
 */
export function bridgeBars(steps) {
  const ends = steps.flatMap((step) => [step.from, step.to])
  const low = Math.min(0, ...ends)
  const high = Math.max(0, ...ends)
  const span = high - low || 1
  return steps.map((step) => {
    const left = ((Math.min(step.from, step.to) - low) / span) * 100
    const width = (Math.abs(step.to - step.from) / span) * 100
    return { ...step, left, width: step.amount ? Math.max(width, 0.5) : 0, zero: ((0 - low) / span) * 100 }
  })
}
