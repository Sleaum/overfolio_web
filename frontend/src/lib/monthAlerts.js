// Snapshot : les alertes du mois, en tête de page. Ce qui mérite ton attention, chacune avec un lien vers l'endroit où
// agir. Fonction pure, testée dans tests/monthAlerts.test.js ; recalculée à chaque ouverture de la page, sur les données
// de la dernière synchronisation.
//
// Trois en-têtes, comme ceux des commits git (ALERT_TAGS) :
//
// fix: une donnée à corriger, qui fausse les autres chiffres
// - sync      un onglet lu par la page pas relu depuis plus de 35 jours, ou 7 jours après les autres (en échec) ;
// - positions des positions datées de plus de 35 jours, même synchronisées ce matin ;
// - suspect   une ligne disparue, apparue ou qui saute sans explication depuis le relevé (lib/recordCompare.js) ;
// - debt      une dette écrite en positif dans portfolio, donc pas comptée (positiveDebts de lib/amounts.js) ;
// - invalid   des cellules illisibles dans une table lue par la page.
//
// warn: une décision à prendre, ou pas
// - cash      liquidités sous 3 mois de dépenses (lib/budgetSavings.js, d'après l'onglet budget) ;
// - move      un sous-type qui a bougé deux fois plus que d'habitude sur 30 jours (lib/priceMoves.js) ;
// - drop      un sous-type ou une ligne à 20 % ou plus sous son plus haut de 12 mois (lib/priceMoves.js) ;
// - gap       un écart à ta cible de plus de 5 points qui s'est creusé depuis le relevé, et pourquoi.
//
// info: bon à savoir
// - month     le sous-type qui explique la moitié au moins de ce que tes placements ont gagné ou perdu ce mois-ci.
//
// Les mouvements de moins de 0,5 % de ton patrimoine financier brut ne donnent pas d'alerte.

import { findColumn, latestDate, rowsOf } from './aggregate.js'
import { amountTable, amountTotals, positiveDebts } from './amounts.js'
import { budgetSavings, liquidAssets, monthsCovered } from './budgetSavings.js'
import { groupOf } from './charts/subAssetPerformance.js'
import { bigDrops, priceGroups, unusualMoves } from './priceMoves.js'
import { compareWithRecord, suspectLines } from './recordCompare.js'
import { readFlows } from './returns.js'
import { periodChanges } from './snapshot.js'
import { categoryLabel, currentAmounts, gapToday, targetSum } from './target.js'
import { withoutUsage } from './usageWealth.js'

/** Seuils des alertes. */
export const ALERT_LIMITS = {
  months: 3, // mois de dépenses en liquidités
  syncDays: 35, // synchronisation et positions
  lagDays: 7, // retard d'un onglet sur le plus récent
  gapPoints: 5, // écart à la cible
  gapWider: 1, // et ce dont il s'est creusé, en points
  share: 0.5, // part du mois expliquée par un seul sous-type
  recordDays: 62, // relevé d'ouverture du mois : au-delà, history n'est pas à jour, pas de comparaison
  minimum: 0.005, // mouvement au moins, en part du patrimoine financier brut
}
/** Alertes affichées d'abord ; les autres se déplient. Et au plus par type d'alerte. */
export const ALERTS_SHOWN = 5
const PER_KIND = 3

/** En-tête de chaque alerte, comme dans un commit git : le même mot dans toutes les langues. */
export const ALERT_TAGS = {
  sync: 'fix',
  positions: 'fix',
  suspect: 'fix',
  debt: 'fix',
  invalid: 'fix',
  cash: 'warn',
  move: 'warn',
  drop: 'warn',
  gap: 'warn',
  month: 'info',
}
const TAG_ORDER = ['fix', 'warn', 'info']

const DAY = 86_400_000
const daysSince = (iso, today) => Math.floor((today.getTime() - Date.parse(iso ?? '')) / DAY)

/** Onglets à relire : [{ name, days }], plus de 35 jours sans synchronisation, ou 7 jours de retard sur le plus récent. */
export function staleTables(tables, today) {
  const ages = Object.entries(tables)
    .map(([name, table]) => ({ name, days: daysSince(table?.synced_at, today) }))
    .filter((item) => Number.isFinite(item.days))
  const newest = Math.min(...ages.map((item) => item.days))
  return ages
    .filter((item) => item.days > ALERT_LIMITS.syncDays || item.days - newest > ALERT_LIMITS.lagDays)
    .sort((a, b) => b.days - a.days)
}

/**
 * Catégories à plus de 5 points de ta cible dont l'écart s'est creusé depuis le relevé : [{ key, label, now, before,
 * cause }]. `now` et `before` : points au-dessus (+) ou au-dessous (−) de la cible ; `cause` : 'price' si les prix seuls
 * expliquent au moins la moitié du chemin, sinon 'flow' (tes achats, ventes et versements). `lines` : compareWithRecord,
 * patrimoine financier net. [] sans cible complète.
 */
export function widerGaps(lines, target) {
  const basis = target?.basis
  const shares = target?.[basis] ?? {}
  if (!lines.length || !basis || Math.abs(targetSum(shares) - 100) >= 0.01) return []
  // La même répartition que « Écart à ta cible », avec les montants d'aujourd'hui, du relevé, ou du relevé aux prix d'aujourd'hui
  const sharesWith = (amountOf) => {
    const rows = lines.map((line) => ({ Asset: line.asset, 'Sub Asset': line.subAsset, 'Assets Master Currency': amountOf(line) }))
    const current = currentAmounts({ columns: ['Asset', 'Sub Asset', 'Assets Master Currency'], rows }, basis, 'net')
    return current && { names: current.names, points: Object.fromEntries(gapToday(current, shares).rows.map((row) => [row.key, -row.gap])) }
  }
  const now = sharesWith((line) => line.after ?? 0)
  const before = sharesWith((line) => line.before ?? 0)
  const priced = sharesWith((line) => (line.before ?? 0) + line.gain)
  if (!now || !before || !priced) return []
  const found = []
  for (const [key, over] of Object.entries(now.points)) {
    const was = before.points[key] ?? -(Number(shares[key]) || 0)
    if (Math.abs(over) <= ALERT_LIMITS.gapPoints || Math.abs(over) - Math.abs(was) < ALERT_LIMITS.gapWider) continue
    const byPrices = (priced.points[key] ?? was) - was
    found.push({ key, label: categoryLabel(key, basis, now.names), now: over, before: was, cause: byPrices / (over - was) >= 0.5 ? 'price' : 'flow' })
  }
  // Deux écarts égaux (deux catégories seulement) : celle qui dépasse d'abord
  const size = (gap) => Math.round(Math.abs(gap.now) * 10)
  return found.sort((a, b) => size(b) - size(a) || b.now - a.now)
}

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
 * `tables` : { portfolio, history (avec les positions et les prix gardés : projection), inout, budget }, null si absente ;
 * `target` : ta cible (Plan > Allocation) ; `usage` : sous-types d'usage ; `today` : date (Date) du jour.
 */
export function monthAlerts({ tables = {}, target = null, usage = [], today = new Date() } = {}) {
  /** @type {Record<string, any>} */
  const all = tables
  const { portfolio, history, inout, budget } = all
  const alerts = []
  const add = (key, id, size, data) => alerts.push({ key, id: id ? `${key}:${id}` : key, tag: ALERT_TAGS[key], size: Math.abs(size), ...data })

  // fix: données à corriger
  const stale = staleTables(all, today)
  if (stale.length) add('sync', '', stale[0].days, { tables: stale })

  const date = findColumn(portfolio?.columns ?? [], ['Date'])
  const dated = (date && latestDate(rowsOf(portfolio), date)) || ''
  const age = dated ? daysSince(dated, today) : 0
  if (age > ALERT_LIMITS.syncDays) add('positions', '', age, { days: age, date: dated })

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

  const debts = portfolio ? positiveDebts(portfolio) : []
  if (debts.length) add('debt', '', debts.length, { names: debts })

  const invalid = Object.entries(all)
    .filter(([, table]) => (table?.invalid_cells ?? 0) > 0)
    .map(([name, table]) => ({ table: name, count: table.invalid_cells }))
  if (invalid.length) add('invalid', '', invalid.reduce((sum, item) => sum + item.count, 0), { tables: invalid })

  // warn: décisions
  if (budget && portfolio) {
    const summary = attempt(() => budgetSavings(budget), null)
    const months = summary ? monthsCovered(liquidAssets(portfolio), summary.expenses) : null
    if (months !== null && months < ALERT_LIMITS.months) add('cash', '', ALERT_LIMITS.months - months, { months })
  }

  const prices = history ? attempt(() => priceGroups(history), null) : null
  if (prices?.latest) {
    for (const move of unusualMoves(prices, minimum).slice(0, PER_KIND)) add('move', move.key, move.change, { move })
    for (const drop of bigDrops(prices, minimum).slice(0, PER_KIND)) add('drop', drop.key, drop.change, { drop })
  }

  if (since && financial) {
    const own = attempt(() => compareWithRecord(financial, withoutUsage(history, usage, history), since, dated), [])
    for (const gap of attempt(() => widerGaps(own, target), []).slice(0, PER_KIND)) add('gap', gap.key, gap.now, { gap, since })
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
