// Patrimoine d'usage : ta résidence, ta voiture… Des biens que tu utilises plutôt que des placements. Ils restent dans
// ton patrimoine (anneau, variations de Snapshot), mais sont mis à part du patrimoine financier, et laissés hors de
// l'écart à ta cible (Snapshot) et de Models > Target : on ne rééquilibre pas sa résidence.
//
// Reconnus par leur sous-type (colonne Sub Asset de portfolio, majuscules et accents ignorés). La liste est gardée sur
// le profil (usage_subtypes, PUT /api/profile/) : retrouvée sur tous tes appareils. Pas encore choisie (null) : la
// liste par défaut, DEFAULT_USAGE. Une entrée est soit un sous-type seul (« Residence » : sous tout type d'actif), soit
// une paire « type d'actif › sous-type » (usagePair : « real estate › euro » ne touche pas « fiat › euro »), soit une
// paire précédée de « ! » (« !fiat › dollar ») : choisie en financier, elle ne suit plus un bien d'usage (règles 2 et 3
// de usageOwner). Le tableau de Snapshot (lib/usageTable.js) n'écrit que des paires (setUsagePairs). Suivent aussi le bien (usageTest) : les lignes de même type d'actif dans la même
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

/** Marque d'une paire choisie en financier : elle ne suit plus un bien d'usage. */
const FINANCIAL = '!'

/** Ensemble des noms d'usage, prêts à comparer (minuscules sans accents) ; sans les paires choisies en financier. */
const usageSet = (names) => new Set((names ?? []).filter((name) => !String(name).startsWith(FINANCIAL)).map(plain))

/** Clés des paires choisies en financier (« !type › sous-type »). */
const financialSet = (names) =>
  new Set((names ?? []).filter((name) => String(name).startsWith(FINANCIAL)).map((name) => plain(String(name).slice(FINANCIAL.length))))

/** Séparateur d'une paire « type d'actif › sous-type » dans la liste du profil. */
export const PAIR = ' › '

/** Entrée de la liste pour un type d'actif et un sous-type, tels qu'écrits dans la feuille. */
export const usagePair = (asset, sub) => `${String(asset ?? '').trim()}${PAIR}${String(sub ?? '').trim()}`

/** Clé de comparaison d'une paire (minuscules sans accents). */
const pairKey = (asset, sub) => `${plain(asset)}${PAIR}${plain(sub)}`

/** Vrai si l'entrée est une paire « type d'actif › sous-type ». */
const isPairName = (name) => String(name).includes(PAIR)

/** Vrai si la ligne (type d'actif, sous-type) est cochée : par son sous-type seul, ou par sa paire. */
const checkedPair = (set, asset, sub) => set.has(plain(sub)) || set.has(pairKey(asset, sub))

/**
 * Bien d'usage que suit chaque ligne de `table` (portfolio, ou des lignes de history) : (ligne) -> { asset, sub, key,
 * envelope } (type d'actif, sous-type et enveloppe du bien, tels qu'écrits ; `key` : sa clé de paire), ou null pour
 * une ligne financière.
 * Une ligne est du patrimoine d'usage si :
 *   1. son sous-type est coché, seul ou dans sa paire « type d'actif › sous-type » : elle est son propre bien ;
 *   2. elle a le même type d'actif (Asset), dans la même enveloppe (colonne Envelope, ou Account dans la feuille),
 *      qu'un bien d'usage : le prêt, l'apport ou la plus-value de la maison, le crédit de la voiture, même rangés sous
 *      un autre sous-type (euro…). Le type d'actif évite d'emporter toute une enveloppe : les liquidités d'un PEA ne
 *      rendent pas ses ETF d'usage ;
 *   3. la même ligne (même instrument, même enveloppe) est un bien d'usage ailleurs dans `reference` : un ancien relevé
 *      de history, d'avant la colonne Sub Asset, est reconnu d'après les relevés suivants et les positions actuelles.
 * Les biens d'usage des règles 2 et 3 se lisent dans `reference` (la table elle-même par défaut ; tout history pour
 * Annual review). Une enveloppe ou un type d'actif vide ne relie rien. Aucun sous-type coché : rien n'est d'usage.
 * Une paire choisie en financier (« !type › sous-type ») ne suit aucun bien : un choix explicite passe avant les règles
 * 2 et 3.
 */
export function usageOwner(table, names, reference = table) {
  const set = usageSet(names)
  const blocked = financialSet(names)
  if (!set.size || !table) return () => null
  const sub = findColumn(table.columns ?? [], ['Sub Asset'])
  const envelope = findColumn(table.columns ?? [], ['Envelope'])
  const asset = findColumn(table.columns ?? [], ['Asset'])
  const instrument = findColumn(table.columns ?? [], ['Instrument'])
  const own = (row, subCol, assetCol, envelopeCol) => {
    const a = assetCol ? toLabel(row[assetCol], '') : ''
    const b = subCol ? toLabel(row[subCol], '') : ''
    return { asset: a, sub: b, key: pairKey(a, b), envelope: envelopeCol ? toLabel(row[envelopeCol], '') : '' }
  }

  // Biens d'usage de la référence : leurs places (enveloppe | type d'actif) et leurs lignes (instrument | enveloppe)
  const refColumns = reference?.columns ?? []
  const refSub = findColumn(refColumns, ['Sub Asset'])
  const refEnvelope = findColumn(refColumns, ['Envelope'])
  const refAsset = findColumn(refColumns, ['Asset'])
  const refInstrument = findColumn(refColumns, ['Instrument'])
  const places = new Map()
  const lines = new Map()
  if (refSub) {
    for (const row of rowsOf(reference)) {
      const good = own(row, refSub, refAsset, refEnvelope)
      if (!good.sub || !checkedPair(set, good.asset, good.sub)) continue
      const env = refEnvelope ? plain(row[refEnvelope]) : ''
      const type = plain(good.asset)
      if (env && type && !places.has(`${env}|${type}`)) places.set(`${env}|${type}`, good)
      const name = refInstrument ? plain(row[refInstrument]) : ''
      if (name && !lines.has(`${name}|${env}`)) lines.set(`${name}|${env}`, good)
    }
  }
  return (row) => {
    const self = own(row, sub, asset, envelope)
    if (sub && self.sub && checkedPair(set, self.asset, self.sub)) return self
    if (blocked.has(self.key)) return null
    const env = envelope ? plain(row[envelope]) : ''
    const type = plain(self.asset)
    if (env && type && places.has(`${env}|${type}`)) return places.get(`${env}|${type}`)
    const name = instrument ? plain(row[instrument]) : ''
    return (name && lines.get(`${name}|${env}`)) || null
  }
}

/** Test « ligne d'usage » (usageOwner) : (ligne) -> vrai ou faux. */
export function usageTest(table, names, reference = table) {
  const owner = usageOwner(table, names, reference)
  return (row) => owner(row) !== null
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
  const ownerOf = usageOwner(portfolio, names, reference)
  const found = new Map()
  let financial = 0
  let usage = 0
  for (const row of rowsOf(amountTable(portfolio, mode === 'net' ? 'net' : 'gross'))) {
    const amount = toNumber(row[value]) || 0
    if (!amount) continue
    const owner = ownerOf(row)
    if (owner) {
      usage += amount
      // Sous-types tels qu'écrits : ceux des biens (une ligne reliée par son enveloppe compte avec son bien)
      if (owner.sub) found.set(plain(owner.sub), owner.sub)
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

/** Paires (type d'actif, sous-type) de `portfolio`, telles qu'écrites, sans doublon : [{ asset, sub }]. */
export function usagePairsOf(portfolio) {
  const sub = portfolio && findColumn(portfolio.columns, ['Sub Asset'])
  if (!sub) return []
  const asset = findColumn(portfolio.columns, ['Asset'])
  const pairs = new Map()
  for (const row of portfolio.rows) {
    const a = asset ? toLabel(row[asset], '') : ''
    const b = toLabel(row[sub], '')
    if (!pairs.has(pairKey(a, b))) pairs.set(pairKey(a, b), { asset: a, sub: b })
  }
  return [...pairs.values()]
}

/** Vrai si la paire (type d'actif, sous-type) compte comme usage dans la liste `names`. */
export const isUsagePair = (names, asset, sub) => checkedPair(usageSet(names), asset, sub)

/**
 * Nouvelle liste après avoir mis les paires `pairs` ([{ asset, sub, follows }]) en usage (`on`) ou en financier.
 * Un sous-type seul de l'ancienne liste qui se trouve dans la feuille est d'abord remplacé par ses paires (`sheetPairs` :
 * usagePairsOf), pour qu'un choix sous un type d'actif ne change pas le même sous-type sous un autre. Un sous-type
 * seul absent de la feuille reste (la liste par défaut : une future ligne Residence comptera en usage).
 * Une paire mise en financier alors qu'elle suit un bien d'usage (`follows` : règles 2 et 3 de usageOwner) est gardée
 * avec la marque « ! », pour ne plus le suivre ; mise en usage, elle perd cette marque.
 */
export function setUsagePairs(names, sheetPairs, pairs, on) {
  const list = names ?? []
  const set = usageSet(list)
  const inSheet = new Set(sheetPairs.map((pair) => plain(pair.sub)))
  const out = new Map()
  const add = (name) => out.set(plain(name), name)
  for (const name of list) if (isPairName(name) || !inSheet.has(plain(name))) add(name)
  for (const pair of sheetPairs) if (set.has(plain(pair.sub))) add(usagePair(pair.asset, pair.sub))
  for (const pair of pairs) {
    const name = usagePair(pair.asset, pair.sub)
    out.delete(plain(name))
    out.delete(plain(FINANCIAL + name))
    if (on) add(name)
    else if (pair.follows) add(FINANCIAL + name)
  }
  return [...out.values()]
}
