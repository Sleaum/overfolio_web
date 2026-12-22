// Patrimoine d'usage : ta résidence, ta voiture… Des biens que tu utilises plutôt que des placements. Ils restent dans
// ton patrimoine (anneau, variations de Snapshot), mais sont mis à part du patrimoine financier, et laissés hors de
// l'écart à ta cible (Snapshot) et de Plan > Allocation : on ne rééquilibre pas sa résidence.
//
// Reconnus par leur sous-type (colonne Sub Asset de portfolio, majuscules et accents ignorés). La liste est gardée sur
// le profil (usage_subtypes, PUT /api/profile/) : retrouvée sur tous tes appareils. Pas encore choisie (null) : la
// liste par défaut, DEFAULT_USAGE. Une entrée est soit un sous-type seul (« Residence » : sous tout type d'actif), soit
// une paire « type d'actif › sous-type » (usagePair : « real estate › euro » ne touche pas « fiat › euro »), soit une
// paire précédée de « ! » (« !fiat › dollar ») : choisie en financier, elle ne suit plus un bien d'usage (règles 2 et 3
// de usageOwner). Le tableau de Snapshot (lib/usageTable.js) n'écrit que des paires (choosePairs). Suivent aussi le
// bien (usageTest) : les lignes de même type d'actif dans la même enveloppe (son prêt, son apport, sa plus-value, rangés
// sous un autre sous-type), et dans un ancien relevé sans Sub Asset, la même ligne (instrument et enveloppe) qu'un bien
// d'usage des relevés suivants. Enfin, par défaut, une ligne real estate dont le Ticker est une devise (« € », « USD »)
// ou vide est d'usage (ta résidence n'a pas de cotation ; une SCPI ou une foncière en a une), et une ligne depreciating
// (des biens qui perdent de la valeur : véhicules…) aussi. Fonctions pures testées dans tests/usageWealth.test.js et
// tests/usageTable.test.js.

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

// Devises écrites dans la colonne Ticker à la place d'une cotation : symboles, et codes ISO (ceux du navigateur)
const CURRENCY_SYMBOLS = ['€', '$', '£', '¥', '฿', '₹', '₩', '₽', '₺', '₪', 'fr', 'us$', 'c$', 'a$', 'hk$', 's$', 'r$', 'eur', 'usd', 'chf', 'gbp', 'jpy', 'thb', 'cad']
const CURRENCIES = new Set([
  ...CURRENCY_SYMBOLS,
  // Intl.supportedValuesOf : navigateurs récents (pas encore dans les types de TypeScript du projet)
  ...(typeof Intl !== 'undefined' && 'supportedValuesOf' in Intl
    ? /** @type {any} */ (Intl).supportedValuesOf('currency').map((/** @type {string} */ code) => code.toLowerCase())
    : []),
])

/** Ticker sans cotation : vide, ou une devise (« € », « $ », « EUR »…). */
export const isCurrencyTicker = (ticker) => {
  const value = plain(ticker)
  return !value || CURRENCIES.has(value)
}

/** Type d'actif des biens qui perdent de la valeur (véhicules…), d'usage par nature. */
const isDepreciating = (asset) => plain(asset) === 'depreciating'

/** Type d'actif immobilier (real estate, immobilier). */
const isRealEstate = (asset) => {
  const value = plain(asset)
  return value.includes('real estate') || value.includes('realestate') || value.includes('immobilier')
}

/** Vrai si la ligne (type d'actif, sous-type) est cochée : par son sous-type seul, ou par sa paire. */
const checkedPair = (set, asset, sub) => set.has(plain(sub)) || set.has(pairKey(asset, sub))

/**
 * Bien d'usage que suit chaque ligne de `table` (portfolio, ou des lignes de history) : (ligne) -> { asset, sub, key,
 * envelope, how } (type d'actif, sous-type et enveloppe du bien, tels qu'écrits ; `key` : sa clé de paire ; `how` : la
 * règle qui l'a reconnue, 'chosen', 'place', 'line', 'ticker' ou 'type'), ou null pour une ligne financière.
 * Une ligne est du patrimoine d'usage si :
 *   1. son sous-type est coché, seul ou dans sa paire « type d'actif › sous-type » : elle est son propre bien ;
 *   2. elle a le même type d'actif (Asset), dans la même enveloppe (colonne Envelope, ou Account dans la feuille),
 *      qu'un bien d'usage : le prêt, l'apport ou la plus-value de la maison, le crédit de la voiture, même rangés sous
 *      un autre sous-type (euro…). Le type d'actif évite d'emporter toute une enveloppe : les liquidités d'un PEA ne
 *      rendent pas ses ETF d'usage ;
 *   3. la même ligne (même instrument, même enveloppe) est un bien d'usage ailleurs dans `reference` : un ancien relevé
 *      de history, d'avant la colonne Sub Asset, est reconnu d'après les relevés suivants et les positions actuelles ;
 *   4. par défaut, son type d'actif est real estate et son Ticker est une devise ou vide (isCurrencyTicker) : un bien
 *      sans cotation, ta résidence ; une SCPI ou une foncière, qui ont un ticker, restent financières. Sans colonne
 *      Ticker, pas de règle 4 ;
 *   5. par défaut, son type d'actif est depreciating : des biens qui perdent de la valeur (véhicules…), d'usage par
 *      nature.
 * Les biens d'usage des règles 2 et 3 se lisent dans `reference` (la table elle-même par défaut ; tout history pour
 * Annual review) : ce sont les sous-types cochés. Une enveloppe ou un type d'actif vide ne relie rien.
 * Une paire choisie en financier (« !type › sous-type ») n'est d'usage par aucune des règles 2 à 5 : un choix explicite
 * passe avant.
 */
export function usageOwner(table, names, reference = table) {
  const set = usageSet(names)
  const blocked = financialSet(names)
  if (!table) return () => null
  const sub = findColumn(table.columns ?? [], ['Sub Asset'])
  const envelope = findColumn(table.columns ?? [], ['Envelope'])
  const asset = findColumn(table.columns ?? [], ['Asset'])
  const instrument = findColumn(table.columns ?? [], ['Instrument'])
  const ticker = findColumn(table.columns ?? [], ['Ticker'])
  if (!set.size && !asset) return () => null
  const own = (row, subCol, assetCol, envelopeCol, how = 'chosen') => {
    const a = assetCol ? toLabel(row[assetCol], '') : ''
    const b = subCol ? toLabel(row[subCol], '') : ''
    return { asset: a, sub: b, key: pairKey(a, b), envelope: envelopeCol ? toLabel(row[envelopeCol], '') : '', how }
  }

  // Biens d'usage de la référence : leurs places (enveloppe | type d'actif) et leurs lignes (instrument | enveloppe)
  const refColumns = reference?.columns ?? []
  const refSub = findColumn(refColumns, ['Sub Asset'])
  const refEnvelope = findColumn(refColumns, ['Envelope'])
  const refAsset = findColumn(refColumns, ['Asset'])
  const refInstrument = findColumn(refColumns, ['Instrument'])
  const places = new Map()
  const lines = new Map()
  if (refSub && set.size) {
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
    if (env && type && places.has(`${env}|${type}`)) return { ...places.get(`${env}|${type}`), how: 'place' }
    const name = instrument ? plain(row[instrument]) : ''
    const line = name && lines.get(`${name}|${env}`)
    if (line) return { ...line, how: 'line' }
    if (ticker && isRealEstate(self.asset) && isCurrencyTicker(row[ticker])) return { ...self, how: 'ticker' }
    if (isDepreciating(self.asset)) return { ...self, how: 'type' }
    return null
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

/** Table portfolio avec ses seules lignes de patrimoine d'usage (Plan > Allocation : répartition de l'usage). */
export function onlyUsage(portfolio, names, reference = portfolio) {
  if (!portfolio) return portfolio
  if (!findColumn(portfolio.columns, ['Sub Asset'])) return { ...portfolio, rows: [] }
  const isUsageRow = usageTest(portfolio, names, reference)
  return { ...portfolio, rows: portfolio.rows.filter((row) => isUsageRow(row)) }
}

/** Table portfolio sans ses lignes de patrimoine d'usage (écart à la cible de Snapshot, Plan > Allocation). */
export function withoutUsage(portfolio, names, reference = portfolio) {
  if (!portfolio) return portfolio
  const sub = findColumn(portfolio.columns, ['Sub Asset'])
  if (!sub) return portfolio
  const isUsageRow = usageTest(portfolio, names, reference)
  const rows = portfolio.rows.filter((row) => !isUsageRow(row))
  // Rien d'usage : la même table (pas de nouveau calcul en aval)
  return rows.length === portfolio.rows.length ? portfolio : { ...portfolio, rows }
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

/**
 * Choix du tableau de Snapshot : nouvelle liste après avoir mis les paires `pairs` ([{ asset, sub }]) de `portfolio` en
 * usage (`on`) ou en financier. En financier, une paire qui resterait d'usage par une autre règle (même compte qu'un
 * bien, même ligne, ticker sans cotation, type depreciating : usageOwner) est marquée « ! » : le choix explicite passe avant. Choisir
 * en financier tout un type d'actif (le bien et ce qui le suit) n'en marque aucune, sauf le ticker.
 */
export function choosePairs(portfolio, names, pairs, on) {
  const sheetPairs = usagePairsOf(portfolio)
  const next = setUsagePairs(names, sheetPairs, pairs, on)
  if (on || !portfolio) return next
  const ownerOf = usageOwner(portfolio, next)
  const sub = findColumn(portfolio.columns, ['Sub Asset'])
  const asset = findColumn(portfolio.columns, ['Asset'])
  const chosen = new Set(pairs.map((pair) => pairKey(pair.asset, pair.sub)))
  const still = new Map()
  for (const row of rowsOf(portfolio)) {
    const a = asset ? toLabel(row[asset], '') : ''
    const b = sub ? toLabel(row[sub], '') : ''
    const key = pairKey(a, b)
    if (chosen.has(key) && ownerOf(row) !== null) still.set(key, { asset: a, sub: b, follows: true })
  }
  return still.size ? setUsagePairs(next, sheetPairs, [...still.values()], false) : next
}
