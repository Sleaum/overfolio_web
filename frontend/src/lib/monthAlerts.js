// Snapshot : les alertes du mois, en tête de page. Ce qui mérite ton attention au bilan mensuel, chacune avec un lien
// vers l'endroit où agir. Fonction pure, testée dans tests/monthAlerts.test.js.
//
// - écart à ta cible de plus de 5 points sur une catégorie (gapToday de lib/target.js, sans le patrimoine d'usage) ;
// - liquidités sous 3 mois de dépenses (lib/budgetSavings.js, d'après l'onglet budget) ;
// - portfolio synchronisée il y a plus de 35 jours ;
// - une ligne de plus de 20 % de ton patrimoine financier (brut), hors liquidités et fonds diversifiés ;
// - une dette écrite en positif dans portfolio, donc pas comptée (positiveDebts de lib/amounts.js) ;
// - des cellules illisibles dans une table lue par la page.

import { findColumn, rowsOf, toLabel, toNumber } from './aggregate.js'
import { amountTable, positiveDebts } from './amounts.js'
import { budgetSavings, liquidAssets, monthsCovered } from './budgetSavings.js'
import { familyOf } from './charts/triangle.js'
import { categoryLabel, currentAmounts, formatPoints, gapToday, targetSum } from './target.js'
import { withoutUsage } from './usageWealth.js'

/** Seuils des alertes. */
export const ALERT_LIMITS = { gapPoints: 5, months: 3, syncDays: 35, line: 0.2 }

// Lignes diversifiées par nature : pas une concentration (mots du sous-type ou de l'instrument)
const DIVERSIFIED = /\b(etf|tracker|fund|funds|fonds|opcvm|sicav|scpi|index)\b/i

const DAY = 86_400_000

/** Catégories à plus de 5 points de la cible : [{ key, label, gap }] ; [] sans cible complète. */
export function targetAlerts(portfolio, target, usage, mode) {
  const basis = target?.basis
  const shares = target?.[basis] ?? {}
  if (!portfolio || !basis || Math.abs(targetSum(shares) - 100) >= 0.01) return []
  const current = currentAmounts(withoutUsage(portfolio, usage), basis, mode)
  if (!current) return []
  return gapToday(current, shares)
    .rows.filter((row) => Math.abs(row.gap) > ALERT_LIMITS.gapPoints)
    .map((row) => ({ key: row.key, label: categoryLabel(row.key, basis, current.names), gap: row.gap }))
}

/** Lignes de plus de 20 % du patrimoine financier (brut) : [{ name, share }], hors liquidités et fonds diversifiés. */
export function concentrationAlerts(portfolio, usage) {
  if (!portfolio) return []
  const table = amountTable(withoutUsage(portfolio, usage), 'gross')
  const column = (names) => findColumn(table.columns, names)
  const asset = column(['Asset'])
  const value = column(['Assets Master Currency'])
  const instrument = column(['Instrument'])
  const sub = column(['Sub Asset'])
  const account = column(['Account', 'Envelope'])
  if (!asset || !value || !instrument) return []
  let total = 0
  const lines = new Map()
  for (const row of rowsOf(table)) {
    const amount = toNumber(row[value])
    if (!(amount > 0)) continue
    total += amount
    const name = toLabel(row[instrument], '')
    const subtype = sub ? toLabel(row[sub], '') : ''
    const family = familyOf({ asset: row[asset], subAsset: subtype, account: account ? row[account] : '', instrument: name })
    if (!name || family === 'cash' || DIVERSIFIED.test(`${subtype} ${name}`)) continue
    lines.set(name, (lines.get(name) ?? 0) + amount) // une même ligne dans deux enveloppes : une seule exposition
  }
  if (!(total > 0)) return []
  return [...lines]
    .map(([name, amount]) => ({ name, share: amount / total }))
    .filter((line) => line.share > ALERT_LIMITS.line)
    .sort((a, b) => b.share - a.share)
}

/**
 * Alertes du mois : [{ key, ... }] dans l'ordre d'importance.
 * `tables` : { portfolio, budget, history, inout } (données de l'API, null si absente) ; `target` : cible de Target ;
 * `usage` : sous-types d'usage ; `mode` : 'gross' ou 'net' (bouton Brut / Net) ; `today` : date (Date) du jour.
 */
export function monthAlerts({ tables = {}, target = null, usage = [], mode = 'net', today = new Date() } = {}) {
  /** @type {Record<string, any>} */
  const all = tables
  const { portfolio, budget } = all
  const alerts = []

  const gaps = targetAlerts(portfolio, target, usage, mode)
  if (gaps.length) alerts.push({ key: 'gap', items: gaps.map((gap) => `${gap.label} ${formatPoints(gap.gap)}`) })

  if (budget && portfolio) {
    let summary = null
    try {
      summary = budgetSavings(budget)
    } catch {
      summary = null // budget illisible : pas d'alerte (la page Budget le dit)
    }
    const months = summary ? monthsCovered(liquidAssets(portfolio), summary.expenses) : null
    if (months !== null && months < ALERT_LIMITS.months) alerts.push({ key: 'cash', months })
  }

  const lines = concentrationAlerts(portfolio, usage)
  if (lines.length) alerts.push({ key: 'line', lines })

  const synced = Date.parse(portfolio?.synced_at ?? '')
  if (Number.isFinite(synced)) {
    const days = Math.floor((today.getTime() - synced) / DAY)
    if (days > ALERT_LIMITS.syncDays) alerts.push({ key: 'sync', days })
  }

  const debts = portfolio ? positiveDebts(portfolio) : []
  if (debts.length) alerts.push({ key: 'debt', names: debts })

  const invalid = Object.entries(all)
    .filter(([, table]) => (table?.invalid_cells ?? 0) > 0)
    .map(([name, table]) => ({ table: name, count: table.invalid_cells }))
  if (invalid.length) alerts.push({ key: 'invalid', tables: invalid })

  return alerts
}
