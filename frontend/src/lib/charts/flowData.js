// Calculs communs aux graphiques « Portfolio Flow » : table `history`, des relevés datés (plusieurs lignes par date).
// Fonctions pures. Un mois est représenté par son dernier relevé, jamais par la somme de ses relevés.

import { findColumn, noteDropped, requireColumns, rowsOf, toLabel, toNumber } from '../aggregate.js'
import { isoToTimestamp, monthKey } from '../dates.js'
import { t } from '../../i18n/index.js'
import { capitalize, formatAmount, formatDateLong, formatMonthKey, percent } from '../format.js'
import { CONTEXT, assignAssetColors } from '../palette.js'

const monthIndex = (key) => {
  const [y, m] = key.split('-').map(Number)
  return y * 12 + m
}

// Colonnes qui désignent une ligne de placement d'un relevé à l'autre (une même ligne revient chaque mois)
const LINE_COLUMNS = ['Area', 'Asset', 'Sub Asset', 'Account', 'Broker', 'Envelope', 'Instrument', 'Ticker', 'Currency Price']
const LABEL_COLUMNS = ['Asset', 'Instrument']
const DAY = 24 * 3600 * 1000

/**
 * Un relevé s'étale parfois sur plusieurs jours : selon la place de cotation, des lignes du relevé de décembre sont
 * datées du 4 et d'autres du 5. Chaque ligne d'un mois datée au plus `windowDays` jours avant le dernier relevé du
 * mois en fait partie : elle prend sa date. Si la même ligne (mêmes Asset, Instrument, Account…) apparaît à
 * plusieurs dates de cette fenêtre, seule la plus récente compte. Les lignes plus anciennes du mois sont écartées,
 * comme avant ; les lignes sans Asset ni Instrument (objectifs) sont gardées telles quelles.
 */
export function monthlyRows(rows, dateColumn, windowDays = 7) {
  const labelled = (row) => LABEL_COLUMNS.some((column) => toLabel(row[column], ''))
  const lineKey = (row) => LINE_COLUMNS.map((column) => toLabel(row[column], '').toLowerCase()).join('|')

  const latest = new Map() // mois -> dernière date d'une ligne de placement
  for (const row of rows) {
    const iso = row[dateColumn]
    if (!iso || !labelled(row)) continue
    const key = monthKey(iso)
    if (!latest.has(key) || iso > latest.get(key)) latest.set(key, iso)
  }

  const inWindow = (iso) => {
    const end = latest.get(monthKey(iso))
    return (isoToTimestamp(end) - isoToTimestamp(iso)) / DAY <= windowDays
  }
  const newest = new Map() // mois + ligne -> date la plus récente de cette ligne dans la fenêtre
  for (const row of rows) {
    const iso = row[dateColumn]
    if (!iso || !labelled(row) || !inWindow(iso)) continue
    const key = `${monthKey(iso)}#${lineKey(row)}`
    if (!newest.has(key) || iso > newest.get(key)) newest.set(key, iso)
  }

  const result = []
  for (const row of rows) {
    const iso = row[dateColumn]
    if (!iso || !labelled(row)) {
      result.push(row)
      continue
    }
    if (!inWindow(iso) || newest.get(`${monthKey(iso)}#${lineKey(row)}`) !== iso) continue
    const end = latest.get(monthKey(iso))
    result.push(iso === end ? row : { ...row, [dateColumn]: end })
  }
  return result
}

/**
 * Dernier relevé de chaque mois : [{ key: '2026-11', iso: '2026-11-14' }], du plus ancien au plus récent.
 * Une feuille contient parfois des dates isolées (un objectif en 2039, un vieux relevé de 2022) qui étireraient
 * un graphique mensuel : seul le plus long enchaînement de mois est gardé (une pause de plus de `maxGap` mois
 * le coupe). `skipped` donne le nombre de mois laissés de côté.
 */
export function monthEnds(rows, dateColumn, maxGap = 6) {
  const latest = new Map()
  for (const row of rows) {
    const iso = row[dateColumn]
    if (!iso) continue
    const key = monthKey(iso)
    if (!latest.has(key) || iso > latest.get(key)) latest.set(key, iso)
  }
  const all = [...latest.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([key, iso]) => ({ key, iso }))

  const runs = []
  for (const month of all) {
    const run = runs[runs.length - 1]
    if (run && monthIndex(month.key) - monthIndex(run[run.length - 1].key) <= maxGap) run.push(month)
    else runs.push([month])
  }
  // Le plus long enchaînement ; à égalité, le plus récent
  const main = runs.reduce((best, run) => (run.length >= best.length ? run : best), [])
  return Object.assign(main, { skipped: all.length - main.length })
}

/** Somme d'une colonne de montants pour chaque date : Map "AAAA-MM-JJ" -> nombre. */
export function totalsByDate(rows, dateColumn, valueColumn) {
  const totals = new Map()
  for (const row of rows) {
    const iso = row[dateColumn]
    if (!iso) continue
    totals.set(iso, (totals.get(iso) ?? 0) + toNumber(row[valueColumn]))
  }
  return totals
}

/**
 * Montants par date puis par libellé : { days: Map(iso -> Map(nom -> montant)), names: [noms] }.
 * Deux écritures qui ne diffèrent que par la casse sont un seul libellé. Chaque libellé est additionné à chaque date
 * (dettes comprises en montants nets), puis seuls les totaux positifs sont gardés ; un total négatif est relevé.
 */
export function groupsByDate(rows, dateColumn, groupColumn, valueColumn, emptyLabel = t('data.unknown')) {
  const days = new Map()
  const names = new Map() // clé en minuscules -> premier libellé rencontré
  for (const row of rows) {
    const iso = row[dateColumn]
    const value = toNumber(row[valueColumn])
    if (!iso || !value) continue
    const label = toLabel(row[groupColumn], emptyLabel)
    const key = label.toLowerCase()
    if (!names.has(key)) names.set(key, label)
    const day = days.get(iso) ?? new Map()
    const name = names.get(key)
    day.set(name, (day.get(name) ?? 0) + value)
    days.set(iso, day)
  }
  const kept = new Set()
  for (const day of days.values()) {
    for (const [name, value] of day) {
      if (value > 0) kept.add(name)
      else {
        if (value < 0) noteDropped(name)
        day.delete(name)
      }
    }
  }
  return { days, names: [...names.values()].filter((name) => kept.has(name)) }
}

/**
 * Colonne de montants d'une devise : le serveur la nomme du code de la devise (EUR, USD…) et la type, qu'elle
 * vienne de la feuille (« Assets USD », « Total USD ») ou des devises calculées par le site.
 * @param {import('../types.js').Table | null | undefined} table
 * @param {string} code
 */
export const currencyColumn = (table, code) => (table?.types?.[code] === 'amount' ? code : null)

/** Droite des moindres carrés sur [[x, y], …] : y = slope * x + intercept. */
export function linearTrend(points) {
  const n = points.length
  const meanX = points.reduce((sum, [x]) => sum + x, 0) / n
  const meanY = points.reduce((sum, [, y]) => sum + y, 0) / n
  let covariance = 0
  let variance = 0
  for (const [x, y] of points) {
    covariance += (x - meanX) * (y - meanY)
    variance += (x - meanX) ** 2
  }
  const slope = variance ? covariance / variance : 0
  return { slope, intercept: meanY - slope * meanX }
}

// Montant dans une devise et étiquette d'axe compacte : définis dans format.js (langue active)
export { compactNumber, money } from '../format.js'

/** 3.2 -> "+3,2 %" ; -1.5 -> "-1,5 %" (le signe est toujours écrit). */
export function signedPercent(points) {
  const text = percent(Math.abs(points) / 100)
  if (points > 0) return `+${text}`
  return points < 0 ? `-${text}` : text
}

/**
 * Montants par type d'actif pour chaque mois (dernier relevé du mois), prêts pour un graphique.
 * `series` suit l'ordre fixe des couleurs ; au-delà de 8 types, les derniers sont regroupés en « Autres ».
 * `values[s][m]` : montant du type `s` au mois `m`. Les mois sans aucun montant positif sont écartés.
 */
export function assetMonthly(sheetRows, dateColumn, assetColumn, valueColumn) {
  const rows = monthlyRows(sheetRows, dateColumn)
  const { days, names } = groupsByDate(rows, dateColumn, assetColumn, valueColumn)
  const { colors, overflow } = assignAssetColors(names)
  const folded = new Set(overflow)

  const series = names
    .filter((name) => !folded.has(name))
    .map((name) => ({
      label: capitalize(name),
      color: colors.get(name).color,
      slot: colors.get(name).slot,
      members: [name],
    }))
    .sort((a, b) => a.slot - b.slot)
  if (overflow.length) series.push({ label: t('data.others'), color: CONTEXT, slot: 99, members: overflow })

  const allMonths = monthEnds(rows, dateColumn)
  const amount = (serie, month) =>
    serie.members.reduce((sum, name) => sum + (days.get(month.iso)?.get(name) ?? 0), 0)
  const months = allMonths.filter((month) => series.some((serie) => amount(serie, month) > 0))

  const values = series.map((serie) => months.map((month) => amount(serie, month)))
  const totals = months.map((_, m) => values.reduce((sum, row) => sum + row[m], 0))
  return { months, series, values, totals, skipped: allMonths.skipped }
}

// Flow 2 (répartition en %) et Flow 3 (montant de chaque type) : même lecture de history, même tableau, même note.
// Seuls le graphique et le contenu des cases diffèrent.

/** Montants par type d'actif de la table `history` (colonnes Date, Asset, Assets Master Currency). */
export function historyAssetMonthly(table) {
  const cols = requireColumns(table, { date: ['Date'], asset: ['Asset'], value: ['Assets Master Currency'] })
  return assetMonthly(rowsOf(table), cols.date, cols.asset, cols.value)
}

/**
 * Vue tableau : un mois par ligne, le plus récent en haut ; une colonne par type d'actif, puis le total du mois.
 * `cell(s, m)` : texte de la case du type `s` au mois `m`.
 * @param {ReturnType<typeof assetMonthly>} model
 * @param {(s: number, m: number) => string} cell
 */
export function assetMonthlyTable(model, cell) {
  return {
    columns: [t('chart.month'), ...model.series.map((serie) => serie.label), t('chart.total')],
    numeric: [false, ...model.series.map(() => true), true],
    rows: model.months
      .map((month, m) => [formatMonthKey(month.key), ...model.series.map((_, s) => cell(s, m)), formatAmount(model.totals[m])])
      .reverse(),
  }
}

/** Note sous le graphique : ce que regroupe « Autres », et les mois isolés laissés de côté. */
export function assetMonthlyNote(model) {
  return [
    model.series.some((serie) => serie.label === t('data.others')) ? t('charts.flow.othersNote', { others: t('data.others') }) : '',
    skippedNote(model.skipped),
  ]
    .filter(Boolean)
    .join(' ')
}

/** Phrase à afficher sous un graphique quand des mois isolés ont été écartés (sinon chaîne vide). */
export function skippedNote(count) {
  if (!count) return ''
  return t('charts.flow.skipped', { count }, count)
}

/** Sous-titre des graphiques mensuels : date du dernier relevé affiché (voir recordsUntil). */
export function monthsSubtitle(months, table = null) {
  const last = months[months.length - 1]
  return last ? recordsUntil(table, last.iso) : ''
}

/**
 * « Relevés jusqu'au 1er novembre 2026. » ; si le dernier point est le mois prochain recopié de portfolio par le
 * serveur (`projection` de la table, daté du 1er du mois suivant), la date de ses positions à la place : « Relevés
 * jusqu'à tes positions du 18 décembre 2026. », jamais une date qui n'est pas encore arrivée.
 */
export function recordsUntil(table, iso) {
  const projection = table?.projection
  if (projection?.date && projection.source_date && iso === projection.date) {
    return t('charts.flow.positionsUntil', { date: formatDateLong(projection.source_date) })
  }
  return t('charts.flow.recordsUntil', { date: formatDateLong(iso) })
}

/** Années des relevés mensuels d'une table (enchaînement principal, sans les dates isolées), de la plus récente à la plus ancienne. */
export function yearsOf(table) {
  const dateColumn = findColumn(table?.columns, ['Date'])
  if (!dateColumn) return []
  return [...new Set(monthEnds(rowsOf(table), dateColumn).map((month) => month.key.slice(0, 4)))].sort().reverse()
}

/**
 * Mois ("2026-03") du premier au dernier relevé, sans trou : un mois sans relevé reste à choisir, pour que le
 * curseur des mois avance d'un mois à chaque cran. Mêmes relevés que yearsOf ; seulement ceux d'une année si `year`.
 */
export function monthsOf(table, year = '') {
  const dateColumn = findColumn(table?.columns, ['Date'])
  if (!dateColumn) return []
  const keys = monthEnds(rowsOf(table), dateColumn).map((month) => month.key)
  if (!keys.length) return []
  const months = []
  for (let index = monthIndex(keys[0]); index <= monthIndex(keys[keys.length - 1]); index += 1) {
    const [y, m] = [Math.floor((index - 1) / 12), ((index - 1) % 12) + 1]
    months.push(`${y}-${String(m).padStart(2, '0')}`)
  }
  return months.filter((key) => !year || key.startsWith(`${year}-`))
}

/**
 * Copie de la table réduite aux lignes des mois `from` à `to` ("2026-03", bornes comprises) ; une borne vide ne limite
 * pas. Sans borne ni colonne de date : table inchangée.
 */
export function filterByMonths(table, from, to) {
  if (!table || (!from && !to)) return table
  const dateColumn = findColumn(table.columns, ['Date'])
  if (!dateColumn) return table
  const inRange = (iso) => Boolean(iso) && (!from || iso.slice(0, 7) >= from) && (!to || iso.slice(0, 7) <= to)
  return { ...table, rows: rowsOf(table).filter((row) => inRange(row[dateColumn])) }
}

/** Copie de la table réduite aux lignes d'une année ("2026") ; `year` vide ou table sans colonne de date : table inchangée. */
export function filterByYear(table, year) {
  if (!table || !year) return table
  const dateColumn = findColumn(table.columns, ['Date'])
  if (!dateColumn) return table
  return { ...table, rows: rowsOf(table).filter((row) => (row[dateColumn] ?? '').startsWith(`${year}-`)) }
}
