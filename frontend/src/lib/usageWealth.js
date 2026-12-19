// Patrimoine d'usage : ta résidence, ta voiture… Des biens que tu utilises plutôt que des placements. Ils restent dans
// ton patrimoine (anneau, variations de Snapshot), mais sont mis à part du patrimoine financier, et laissés hors de
// l'écart à ta cible (Snapshot) et de Models > Target : on ne rééquilibre pas sa résidence.
//
// Reconnus par leur sous-type (colonne Sub Asset de portfolio, majuscules et accents ignorés). La liste est gardée sur
// le profil (usage_subtypes, PUT /api/profile/) : retrouvée sur tous tes appareils. Pas encore choisie (null) : la
// liste par défaut, DEFAULT_USAGE. Suivent aussi le bien (usageTest) : les lignes de même type d'actif dans la même
// enveloppe (son prêt, son apport, sa plus-value, rangés sous un autre sous-type), et dans un ancien relevé sans
// Sub Asset, la même ligne (instrument et enveloppe) qu'un bien d'usage des relevés suivants. Fonctions pures testées dans
// tests/usageWealth.test.js.

import { findColumn, rowsOf, toLabel, toNumber } from './aggregate.js'
import { amountTable } from './amounts.js'
import { createProfileSetting } from './profileSetting.js'

/** Sous-types d'usage reconnus quand tu n'as rien choisi : résidence et véhicule, en anglais et en français. */
export const DEFAULT_USAGE = ['Residence', 'Main residence', 'Résidence principale', 'Vehicle', 'Véhicule', 'Car', 'Voiture']

const MAX_USAGE = 50

const plain = (text) =>
  String(text ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Liste reçue (profil ou choix) -> noms sans doublon ; null (pas encore choisie) -> liste par défaut ; sinon null. */
export function cleanUsage(raw) {
  if (raw === null || raw === undefined) return [...DEFAULT_USAGE]
  if (!Array.isArray(raw) || raw.length > MAX_USAGE) return null
  const seen = new Set()
  const names = []
  for (const name of raw) {
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) return null
    if (!seen.has(plain(name))) {
      seen.add(plain(name))
      names.push(name.trim())
    }
  }
  return names
}

export const usageSetting = createProfileSetting({
  field: 'usage_subtypes',
  default: () => [...DEFAULT_USAGE],
  validate: cleanUsage,
})

/** Sous-types d'usage choisis (réactif). */
export const usageSubtypes = usageSetting.value

/** Ensemble des noms d'usage, prêts à comparer (minuscules sans accents). */
const usageSet = (names) => new Set((names ?? []).map(plain))

/**
 * Test « ligne d'usage » pour les lignes de `table` (portfolio, ou des lignes de history) : (ligne) -> vrai ou faux.
 * Une ligne est du patrimoine d'usage si :
 *   1. son sous-type (Sub Asset) est coché ;
 *   2. elle a le même type d'actif (Asset), dans la même enveloppe (colonne Envelope, ou Account dans la feuille),
 *      qu'un bien d'usage : le prêt, l'apport ou la plus-value de la maison, le crédit de la voiture, même rangés sous
 *      un autre sous-type (euro…). Le type d'actif évite d'emporter toute une enveloppe : les liquidités d'un PEA ne
 *      rendent pas ses ETF d'usage ;
 *   3. la même ligne (même instrument, même enveloppe) est un bien d'usage ailleurs dans `reference` : un ancien relevé
 *      de history, d'avant la colonne Sub Asset, est reconnu d'après les relevés suivants et les positions actuelles.
 * Les biens d'usage des règles 2 et 3 se lisent dans `reference` (la table elle-même par défaut ; tout history pour
 * Annual review). Une enveloppe ou un type d'actif vide ne relie rien. Aucun sous-type coché : rien n'est d'usage.
 */
export function usageTest(table, names, reference = table) {
  const set = usageSet(names)
  const sub = findColumn(table?.columns ?? [], ['Sub Asset'])
  if (!set.size || !table) return () => false
  const envelope = findColumn(table.columns, ['Envelope'])
  const asset = findColumn(table.columns, ['Asset'])
  const instrument = findColumn(table.columns, ['Instrument'])

  // Biens d'usage de la référence : leurs places (enveloppe | type d'actif) et leurs lignes (instrument | enveloppe)
  const refColumns = reference?.columns ?? []
  const refSub = findColumn(refColumns, ['Sub Asset'])
  const refEnvelope = findColumn(refColumns, ['Envelope'])
  const refAsset = findColumn(refColumns, ['Asset'])
  const refInstrument = findColumn(refColumns, ['Instrument'])
  const places = new Set()
  const lines = new Set()
  if (refSub) {
    for (const row of rowsOf(reference)) {
      if (!set.has(plain(row[refSub]))) continue
      const env = refEnvelope ? plain(row[refEnvelope]) : ''
      const type = refAsset ? plain(row[refAsset]) : ''
      if (env && type) places.add(`${env}|${type}`)
      const name = refInstrument ? plain(row[refInstrument]) : ''
      if (name) lines.add(`${name}|${env}`)
    }
  }
  return (row) => {
    if (sub && set.has(plain(row[sub]))) return true
    const env = envelope ? plain(row[envelope]) : ''
    const type = asset ? plain(row[asset]) : ''
    if (env && type && places.has(`${env}|${type}`)) return true
    const name = instrument ? plain(row[instrument]) : ''
    return Boolean(name) && lines.has(`${name}|${env}`)
  }
}

/**
 * Patrimoine financier et patrimoine d'usage de `portfolio`, en brut ou en net (`mode`, comme le bouton Brut / Net) :
 * { financial, usage, subtypes } ; `subtypes` : les sous-types d'usage trouvés, tels qu'écrits dans la feuille.
 * En net, le prêt du bien (même sous-type ou même enveloppe : usageTest) est retiré de l'usage. `reference` : voir
 * usageTest (Annual review : tout history). null sans colonne Sub Asset ou sans montants.
 */
export function splitUsage(portfolio, names, mode = 'net', reference = portfolio) {
  if (!portfolio) return null
  const sub = findColumn(portfolio.columns, ['Sub Asset'])
  const value = findColumn(portfolio.columns, ['Assets Master Currency'])
  if (!sub || !value) return null
  const isUsageRow = usageTest(portfolio, names, reference)
  const checked = usageSet(names)
  const found = new Map()
  let financial = 0
  let usage = 0
  for (const row of rowsOf(amountTable(portfolio, mode === 'net' ? 'net' : 'gross'))) {
    const amount = toNumber(row[value]) || 0
    if (!amount) continue
    if (isUsageRow(row)) {
      usage += amount
      // Sous-types tels qu'écrits : ceux cochés (une ligne reliée par son enveloppe garde le sous-type de son bien)
      if (checked.has(plain(row[sub]))) found.set(plain(row[sub]), toLabel(row[sub]))
    } else {
      financial += amount
    }
  }
  return { financial, usage, subtypes: [...found.values()] }
}

/** Table portfolio sans ses lignes de patrimoine d'usage (écart à la cible de Snapshot, Models > Target). */
export function withoutUsage(portfolio, names, reference = portfolio) {
  if (!portfolio) return portfolio
  const sub = findColumn(portfolio.columns, ['Sub Asset'])
  if (!sub || !usageSet(names).size) return portfolio
  const isUsageRow = usageTest(portfolio, names, reference)
  return { ...portfolio, rows: portfolio.rows.filter((row) => !isUsageRow(row)) }
}

/** Sous-types de portfolio (valeurs de Sub Asset), triés, pour choisir ceux d'usage. */
export function subtypesOf(portfolio) {
  const sub = portfolio && findColumn(portfolio.columns, ['Sub Asset'])
  if (!sub) return []
  const names = new Map()
  for (const row of portfolio.rows) {
    const label = toLabel(row[sub], '')
    if (label && !names.has(plain(label))) names.set(plain(label), label)
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b))
}

/** Vrai si `name` est dans la liste `names` (majuscules et accents ignorés). */
export const isUsage = (name, names) => usageSet(names).has(plain(name))

/** Nouvelle liste après avoir coché (`on`) ou décoché un sous-type. */
export function toggleUsage(names, name, on) {
  const rest = names.filter((item) => plain(item) !== plain(name))
  return on ? [...rest, name] : rest
}
