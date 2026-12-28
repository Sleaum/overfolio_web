// « Évolution par type d'actif » (lib/charts/flowAssets.js) : les courbes à choisir, un type d'actif ou un sous-type
// (colonnes Asset et Sub Asset de history), sur un seul graphique. Par défaut, tous les types. Le choix est gardé par le
// navigateur (préférence assetLines) ; une courbe absente de la période affichée y reste, pour revenir avec elle.

import { ref } from 'vue'
import { findColumn, requireColumns, rowsOf, toLabel, toNumber } from './aggregate.js'
import { historyAssetMonthly, monthlyRows } from './charts/flowData.js'
import { capitalize } from './format.js'
import { familyShade } from './palette.js'
import { readPreference, writePreference } from './preferences.js'
import { t } from '../i18n/index.js'

const validKeys = (value) => (Array.isArray(value) && value.length && value.every((key) => typeof key === 'string') ? [...new Set(value)] : null)

function stored() {
  try {
    return validKeys(JSON.parse(readPreference('assetLines') ?? 'null'))
  } catch {
    return null
  }
}

/** Courbes choisies : liste de clés (« crypto », « crypto|bitcoin »), ou null : tous les types. */
export const chosenLines = ref(stored())

export function setChosenLines(keys) {
  chosenLines.value = validKeys(keys)
  writePreference('assetLines', chosenLines.value ? JSON.stringify(chosenLines.value) : null)
}

/** Ajoute ou retire une courbe ; `lines` : celles de assetLines(). La dernière affichée reste. */
export function toggleLine(key, lines) {
  const shown = selectedLines(lines).map((line) => line.key)
  if (!shown.includes(key)) return setChosenLines([...new Set([...(chosenLines.value ?? []), ...shown, key])])
  if (shown.length > 1) setChosenLines([...new Set([...(chosenLines.value ?? []), ...shown])].filter((item) => item !== key))
}

/** Les courbes à dessiner, dans l'ordre des types ; aucune de celles choisies dans la table : tous les types. */
export function selectedLines(lines, keys = chosenLines.value) {
  const found = keys ? lines.filter((line) => keys.includes(line.key)) : []
  return found.length ? found : lines.filter((line) => !line.sub)
}

/**
 * Toutes les courbes possibles de `history` (déjà en brut ou en net) : { months, totals, skipped, lines }, avec
 * lines : [{ key, label, type (libellé du type), color, sub, values (un montant par mois) }], chaque type suivi de ses
 * sous-types, par ordre alphabétique. Un sous-type a une nuance de la couleur de son type (familyShade).
 * En net, un sous-type négatif sur l'ensemble des mois (un prêt) est retiré du plus gros sous-type de son type.
 */
export function assetLines(table) {
  const base = historyAssetMonthly(table)
  const { months, series, values, totals } = base
  const cols = requireColumns(table, { date: ['Date'], asset: ['Asset'], value: ['Assets Master Currency'] })
  const subColumn = findColumn(table.columns, ['Sub Asset'])
  const monthOf = new Map(months.map((month, m) => [month.iso, m]))
  const typeOf = new Map(series.flatMap((serie, s) => serie.members.map((name) => [name.toLowerCase(), s])))
  const subs = series.map(() => new Map()) // par type : sous-type en minuscules -> { label, values }

  for (const row of subColumn ? monthlyRows(rowsOf(table), cols.date) : []) {
    const m = monthOf.get(row[cols.date])
    const s = typeOf.get(toLabel(row[cols.asset], t('data.unknown')).toLowerCase())
    const amount = toNumber(row[cols.value])
    if (m === undefined || s === undefined || !amount) continue
    const label = capitalize(toLabel(row[subColumn], '') || series[s].label)
    const key = label.toLowerCase()
    if (!subs[s].has(key)) subs[s].set(key, { label, values: months.map(() => 0) })
    subs[s].get(key).values[m] += amount
  }

  const lines = series.flatMap((serie, s) => {
    const typeKey = serie.members.length === 1 ? serie.members[0].toLowerCase() : 'others'
    const type = { key: typeKey, label: serie.label, type: serie.label, color: serie.color, sub: false, values: values[s] }
    const all = [...subs[s].entries()].map(([key, item]) => ({ key, ...item, sum: item.values.reduce((a, b) => a + b, 0) }))
    const kept = all.filter((item) => item.sum > 0)
    const biggest = [...kept].sort((a, b) => b.sum - a.sum)[0]
    if (biggest) for (const loan of all.filter((item) => item.sum < 0)) biggest.values = biggest.values.map((value, m) => value + loan.values[m])
    const own = kept
      .filter((item) => !(kept.length === 1 && item.key === serie.label.toLowerCase())) // rien de plus que le type
      .sort((a, b) => a.label.localeCompare(b.label, 'fr'))
      .map((item, i) => ({
        key: `${typeKey}|${item.key}`,
        label: item.label,
        type: serie.label,
        color: familyShade(serie.color, 1 + (i % 7)),
        sub: true,
        values: item.values.map((value) => Math.max(0, value)),
      }))
    return [type, ...own]
  })

  // Deux courbes de même nom : le type entre parenthèses pour les sous-types
  const count = new Map()
  for (const line of lines) count.set(line.label.toLowerCase(), (count.get(line.label.toLowerCase()) ?? 0) + 1)
  for (const line of lines) if (line.sub && count.get(line.label.toLowerCase()) > 1) line.label = `${line.label} (${line.type})`
  return { months, totals, skipped: base.skipped, series, lines }
}
