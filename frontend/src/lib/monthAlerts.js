// Month review, mois le plus récent : les alertes de tes positions du mois en cours. Seulement ce qui s'est passé depuis le relevé qui ouvre le
// mois (ou sur les 30 derniers jours), chacune avec un lien vers l'endroit où agir. Les alertes sur une année sont sur
// Annual review (lib/yearAlerts.js). Fonction pure, testée dans tests/monthAlerts.test.js ; recalculée à chaque
// ouverture de la page, sur les données de la dernière synchronisation.
//
// Trois en-têtes, comme ceux des commits git (ALERT_TAGS) :
//
// fix: une donnée à corriger
// - suspect   une ligne disparue, apparue ou qui saute sans explication depuis le relevé (lib/recordCompare.js).
//
// warn: une décision à prendre, ou pas
// - move      un sous-type qui a bougé deux fois plus que d'habitude sur 30 jours (lib/priceMoves.js).
//
// info: bon à savoir
// - month     le sous-type qui explique la moitié au moins de ce que tes placements ont gagné ou perdu ce mois-ci.
//
// Pas d'alerte sur ta cible : l'écart se répète de mois en mois, et Plan > Allocation le montre déjà.
//
// Les mouvements de moins de 0,5 % de ton patrimoine financier brut ne donnent pas d'alerte.

import { findColumn, latestDate, rowsOf } from './aggregate.js'
import { amountTable, amountTotals } from './amounts.js'
import { groupOf } from './charts/subAssetPerformance.js'
import { priceGroups, unusualMoves } from './priceMoves.js'
import { compareWithRecord, suspectLines } from './recordCompare.js'
import { readFlows } from './returns.js'
import { periodChanges } from './snapshot.js'
import { withoutUsage } from './usageWealth.js'

/** Seuils des alertes. */
export const ALERT_LIMITS = {
  share: 0.5, // part du mois expliquée par un seul sous-type
  recordDays: 62, // relevé d'ouverture du mois : au-delà, history n'est pas à jour, pas de comparaison
  minimum: 0.005, // mouvement au moins, en part du patrimoine financier brut
}
/** Alertes affichées d'abord ; les autres se déplient. Et au plus par type d'alerte. */
export const ALERTS_SHOWN = 5
const PER_KIND = 3

/** En-tête de chaque alerte, comme dans un commit git : le même mot dans toutes les langues. */
export const ALERT_TAGS = {
  suspect: 'fix',
  move: 'warn',
  month: 'info',
}
const TAG_ORDER = ['fix', 'warn', 'info']

const DAY = 86_400_000
/** Le sous-type qui explique au moins la moitié du gain ou de la perte du mois : { key, label, gain, total }, ou null. */
export function monthDriver(lines, minimum = 0) {
  const groups = new Map()
  for (const line of lines) {
    const { key, label } = groupOf(line)
    const group = groups.get(key) ?? { key, label, gain: 0 }
    group.gain += line.gain
    groups.set(key, group)
  }
  const total = [...groups.values()].reduce((sum, group) => sum + group.gain, 0)
  if (!total || Math.abs(total) < minimum || groups.size < 2) return null
  const [top] = [...groups.values()].sort((a, b) => (b.gain - a.gain) * Math.sign(total))
  return top.gain / total >= ALERT_LIMITS.share ? { ...top, total } : null
}

/** Résultat d'un calcul, ou `fallback` si une table n'a pas les colonnes attendues (la page concernée le dit déjà). */
function attempt(compute, fallback) {
  try {
    return compute()
  } catch {
    return fallback
  }
}

/**
 * Alertes du mois : { alerts: [{ key, id, tag, size, ... }], asOf, since } ; `asOf` : date des positions, `since` : relevé
 * de history auquel elles sont comparées ('' sans relevé). Rangées par en-tête (fix, warn, info) puis par importance.
 * `id` et `size` : pour le bouton Vu (lib/alertsSeen.js), une alerte vue revient si elle s'aggrave.
 * `tables` : { portfolio, history (avec les positions et les prix gardés : projection), inout }, null si absente ;
 * `usage` : sous-types d'usage.
 */
export function monthAlerts({ tables = {}, usage = [] } = {}) {
  /** @type {Record<string, any>} */
  const all = tables
  const { portfolio, history, inout } = all
  const alerts = []
  const add = (key, id, size, data) => alerts.push({ key, id: id ? `${key}:${id}` : key, tag: ALERT_TAGS[key], size: Math.abs(size), ...data })

  const date = findColumn(portfolio?.columns ?? [], ['Date'])
  const dated = (date && latestDate(rowsOf(portfolio), date)) || ''

  // Tes positions face au relevé qui ouvre le mois, le même que « Ce mois-ci »
  const financial = portfolio ? withoutUsage(portfolio, usage) : null
  const minimum = financial ? attempt(() => amountTotals(financial).assets, 0) * ALERT_LIMITS.minimum : 0
  const since = dated && history ? attempt(() => netMonthStart(portfolio, history, dated), '') : ''
  const lines = attempt(() => compareWithRecord(portfolio, history, since, dated), [])
  let suspects = []
  if (lines.length) {
    const flows = inout ? attempt(() => readFlows(inout), null) : null
    const inflow = flows && flows.filter((flow) => flow.iso > since && flow.iso <= dated).reduce((sum, flow) => sum + flow.amount, 0)
    suspects = suspectLines(lines, inflow, minimum)
    for (const line of suspects.slice(0, PER_KIND)) add('suspect', line.key, line.amount, { line, since })
  }

  const prices = history ? attempt(() => priceGroups(history), null) : null
  if (prices?.latest) {
    for (const move of unusualMoves(prices, minimum).slice(0, PER_KIND)) add('move', move.key, move.change, { move })
  }

  if (since && financial) {
    const own = attempt(() => compareWithRecord(financial, withoutUsage(history, usage, history), since, dated), [])
    // info: un prix suspect fausserait cette phrase, l'alerte fix: passe d'abord
    const driver = suspects.some((line) => line.kind === 'price') ? null : monthDriver(own, minimum)
    if (driver) add('month', driver.key, driver.gain, { driver, since })
  }

  alerts.sort((a, b) => TAG_ORDER.indexOf(a.tag) - TAG_ORDER.indexOf(b.tag))
  return { alerts, asOf: dated, since }
}

/** Date du relevé qui ouvre le mois des positions, le même que « Ce mois-ci » de Snapshot ; '' sans relevé assez récent. */
function netMonthStart(portfolio, history, asOf) {
  const { assets, debts } = amountTotals(portfolio)
  const since = periodChanges(amountTable(history, 'net'), asOf, assets + debts).month?.since ?? ''
  return since && Date.parse(asOf) - Date.parse(since) <= ALERT_LIMITS.recordDays * DAY ? since : ''
}
