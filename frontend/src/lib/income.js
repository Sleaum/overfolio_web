// Revenus de tes placements (onglet facultatif `income`, une ligne par revenu reçu) : dividendes, loyers, intérêts.
// Colonnes : Date et Amount (montant reçu) indispensables ; Type (dividende, loyer, intérêts…), Instrument et Envelope
// facultatives. Le type se lit dans la colonne Type, sans majuscules ni accents ; sans elle ou sans mot reconnu, le
// revenu est classé dans « Autres revenus ». Les montants sont déjà dans la devise d'affichage (convertis par le serveur).
// Utilisé par Annual review (components/AnnualIncome.vue) : total de l'année, par type, mois par mois, par source.

import { findColumn, rowsOf, toLabel } from './aggregate.js'

/** Types de revenus, dans l'ordre d'affichage. */
export const INCOME_KINDS = ['dividends', 'rents', 'interest', 'other']

// Mots qui donnent le type (sans accents, en minuscules), en français, en anglais et en thaï
/** @type {[string, string[]][]} */
const KIND_WORDS = [
  ['dividends', ['divid', 'distribution', 'acompte', 'ปันผล']],
  ['rents', ['loyer', 'rent', 'location', 'lease', 'ค่าเช่า']],
  ['interest', ['interet', 'interest', 'coupon', 'ดอกเบี้ย']],
]

const plain = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Type d'un revenu d'après le texte de sa colonne Type : 'dividends', 'rents', 'interest' ou 'other'. */
export function incomeKind(text) {
  const value = plain(text)
  if (!value) return 'other'
  for (const [kind, words] of KIND_WORDS) if (words.some((word) => value.includes(word))) return kind
  return 'other'
}

/**
 * Lignes lisibles de l'onglet : [{ iso, kind, amount, source }], datées et d'un montant non nul.
 * `source` : l'instrument, sinon l'enveloppe, sinon '' (la page écrit « Non renseigné »). Rien sans Date ni Amount.
 */
export function readIncome(table) {
  const columns = table?.columns ?? []
  const dateCol = findColumn(columns, ['Date'])
  const amountCol = findColumn(columns, ['Amount'])
  if (!dateCol || !amountCol) return []
  const typeCol = findColumn(columns, ['Type'])
  const instrumentCol = findColumn(columns, ['Instrument'])
  const envelopeCol = findColumn(columns, ['Envelope'])
  const entries = []
  for (const row of rowsOf(table)) {
    const iso = typeof row[dateCol] === 'string' ? row[dateCol].slice(0, 10) : ''
    const amount = row[amountCol]
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || typeof amount !== 'number' || !Number.isFinite(amount) || amount === 0) continue
    const instrument = instrumentCol ? toLabel(row[instrumentCol], '') : ''
    const envelope = envelopeCol ? toLabel(row[envelopeCol], '') : ''
    entries.push({ iso, kind: incomeKind(typeCol ? row[typeCol] : ''), amount, source: instrument || envelope })
  }
  return entries
}

/**
 * Revenus de l'année `year` (texte « 2025 ») :
 *   total, count            somme et nombre de revenus de l'année ;
 *   previous                total de l'année d'avant, ou null si l'onglet n'a rien avant cette année ;
 *   kinds                   [{ kind, amount, share, previous }] pour chaque type présent cette année ou l'année d'avant ;
 *   months                  12 mois, { [kind]: montant } (janvier en premier) ;
 *   sources                 [{ name, amount, share }] par instrument, du plus gros au plus petit ;
 *   yield                   total / patrimoine de départ (`base`, financier de préférence), ou null.
 * null quand l'année n'a aucun revenu.
 */
export function yearIncome(entries, year, base = null) {
  const prefix = String(year)
  const previousPrefix = String(Number(year) - 1)
  const current = entries.filter((entry) => entry.iso.startsWith(prefix))
  if (!current.length) return null
  const before = entries.filter((entry) => entry.iso.startsWith(previousPrefix))
  const hasBefore = entries.some((entry) => entry.iso < `${prefix}-01-01`)

  const sum = (list) => list.reduce((total, entry) => total + entry.amount, 0)
  const total = sum(current)
  const kinds = INCOME_KINDS.map((kind) => {
    const amount = sum(current.filter((entry) => entry.kind === kind))
    const last = sum(before.filter((entry) => entry.kind === kind))
    return { kind, amount, share: total ? amount / total : 0, previous: hasBefore ? last : null }
  }).filter((item) => item.amount !== 0 || (item.previous ?? 0) !== 0)

  const months = Array.from({ length: 12 }, () => Object.fromEntries(INCOME_KINDS.map((kind) => [kind, 0])))
  for (const entry of current) months[Number(entry.iso.slice(5, 7)) - 1][entry.kind] += entry.amount

  const bySource = new Map()
  for (const entry of current) bySource.set(entry.source, (bySource.get(entry.source) ?? 0) + entry.amount)
  const sources = [...bySource]
    .map(([name, amount]) => ({ name, amount, share: total ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount)

  return {
    year: prefix,
    total,
    count: current.length,
    previous: hasBefore ? sum(before) : null,
    kinds,
    months,
    sources,
    yield: typeof base === 'number' && base > 0 ? total / base : null,
  }
}
