// Envelopes : plafonds et dates clés de chaque enveloppe, d'après l'onglet facultatif `envelopes` de la feuille (une
// ligne par enveloppe : Envelope, Opened, Contributions, et au besoin Ceiling et Type ; backend/googlesheet/schema.py).
// Fonctions pures (tests/envelopeAccounts.test.js).
//
// Règles françaises connues du site (montants en euros, en vigueur en 2026) : le type d'une enveloppe se lit dans sa
// colonne Type, sinon dans son nom. Une colonne Ceiling de la feuille passe avant le plafond connu.
// - PEA : 150 000 € de versements ; 5 ans après l'ouverture, les gains sont exonérés d'impôt sur le revenu ;
// - PEA-PME : 225 000 € de versements avec le PEA ; mêmes 5 ans ;
// - assurance vie : pas de plafond ; 8 ans après l'ouverture, un abattement annuel s'applique aux gains retirés ;
// - Livret A : 22 950 € ; LDDS : 12 000 € ; LEP : 10 000 € (versements, hors intérêts) ;
// - PER, PEE, CTO : pas de plafond de versements suivi ici, pas de date clé à l'ouverture.

import { findColumn, rowsOf, toLabel, toNumber } from './aggregate.js'

/** Types d'enveloppes reconnus, dans l'ordre où les chercher (PEA-PME avant PEA). */
export const ENVELOPE_RULES = [
  { kind: 'peaPme', pattern: /pea[\s-]*pme/i, ceiling: 225000, keyYears: 5 },
  { kind: 'pea', pattern: /\bpea\b/i, ceiling: 150000, keyYears: 5 },
  { kind: 'lifeInsurance', pattern: /assurance[\s-]*vie|life[\s-]*insurance|\bav\b/i, ceiling: null, keyYears: 8 },
  { kind: 'livretA', pattern: /livret\s*a\b/i, ceiling: 22950, keyYears: null },
  { kind: 'ldds', pattern: /\bldds?\b/i, ceiling: 12000, keyYears: null },
  { kind: 'lep', pattern: /\blep\b/i, ceiling: 10000, keyYears: null },
  { kind: 'per', pattern: /\bper(in|co)?\b|plan d.?[ée]pargne retraite/i, ceiling: null, keyYears: null },
  { kind: 'pee', pattern: /\bpee\b|plan d.?[ée]pargne entreprise/i, ceiling: null, keyYears: null },
  { kind: 'cto', pattern: /\bcto\b|compte[\s-]*titres/i, ceiling: null, keyYears: null },
]

/** Règle d'une enveloppe d'après son type (colonne Type) ou son nom ; null si aucune ne correspond. */
export function ruleOf(name, type = '') {
  return ENVELOPE_RULES.find((rule) => rule.pattern.test(type)) ?? ENVELOPE_RULES.find((rule) => rule.pattern.test(name)) ?? null
}

/** "AAAA-MM-JJ" `years` ans après `iso` (le 29 février devient le 28). */
export function addYears(iso, years) {
  const [y, m, d] = iso.split('-').map(Number)
  const day = m === 2 && d === 29 ? 28 : d
  return `${y + years}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** Années pleines entre `fromIso` et `toIso`. */
export function fullYears(fromIso, toIso) {
  const [y1, m1, d1] = fromIso.split('-').map(Number)
  const [y2, m2, d2] = toIso.split('-').map(Number)
  return y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0)
}

/**
 * Enveloppes de l'onglet `envelopes`, au `todayIso`. `toDisplay(eur)` : un montant en euros dans la devise
 * d'affichage (null sans taux), pour les plafonds connus ; un plafond de la feuille est déjà dans cette devise.
 * Renvoie [{ name, kind, opened, years, keyDate, keyReached, contributions, ceiling, room, share }] ; ce que la
 * feuille ne donne pas vaut null. `room` : ce qu'il reste à verser avant le plafond ; `share` : versements / plafond.
 */
export function envelopeAccounts(table, todayIso, toDisplay = (eur) => eur) {
  if (!table?.columns) return []
  const nameCol = findColumn(table.columns, ['Envelope'])
  if (!nameCol) return []
  const openedCol = findColumn(table.columns, ['Opened'])
  const contribCol = findColumn(table.columns, ['Contributions'])
  const ceilingCol = findColumn(table.columns, ['Ceiling'])
  const typeCol = findColumn(table.columns, ['Type'])

  const accounts = []
  for (const row of rowsOf(table)) {
    const name = toLabel(row[nameCol], '')
    if (!name) continue
    const rule = ruleOf(name, typeCol ? toLabel(row[typeCol], '') : '')
    const opened = openedCol && typeof row[openedCol] === 'string' && row[openedCol] ? row[openedCol] : null
    const raw = contribCol ? row[contribCol] : null
    const given = raw === null || raw === undefined || raw === '' ? NaN : toNumber(raw)
    const contributions = Number.isFinite(given) ? given : null
    const sheetCeiling = ceilingCol ? toNumber(row[ceilingCol]) : NaN
    const ceiling = sheetCeiling > 0 ? sheetCeiling : rule?.ceiling ? toDisplay(rule.ceiling) : null
    const keyDate = opened && rule?.keyYears ? addYears(opened, rule.keyYears) : null
    accounts.push({
      name,
      kind: rule?.kind ?? null,
      opened,
      years: opened ? Math.max(0, fullYears(opened, todayIso)) : null,
      keyYears: rule?.keyYears ?? null,
      keyDate,
      keyReached: keyDate ? keyDate <= todayIso : null,
      contributions,
      ceiling,
      room: ceiling !== null && contributions !== null ? Math.max(0, ceiling - contributions) : null,
      share: ceiling > 0 && contributions !== null ? Math.min(1, Math.max(0, contributions / ceiling)) : null,
    })
  }
  return accounts
}
