// Models > Estate, « Par actif » (components/estate/EstateAssets.vue) : chaque ligne de portfolio reçoit un régime de
// transmission, déduit de son enveloppe et de son type, et que tu peux changer (gardé sur le profil : assetRegimes) :
// - 'estate' : dans la succession, au barème ;
// - 'residence' : dans la succession, ta résidence principale (20 % de moins si ta famille l'occupe) ;
// - 'lifeInsurance' : hors succession, assurance vie (articles 990 I et 757 B, contrat par contrat : l'enveloppe) ;
// - 'dutreil' : régime à part, des parts d'entreprise sous pacte Dutreil (75 % de leur valeur exonérés) ;
// - 'notMine' : pas à toi (le contrat ou le compte de ton conjoint, par exemple) : laissé de côté.
// Par défaut : une enveloppe d'assurance vie (ruleOf de lib/envelopeAccounts.js) -> lifeInsurance ; ton immobilier
// d'usage (usageOwner) -> residence ; le reste -> estate. Fonctions pures, testées dans tests/estateAssets.test.js.

import { findColumn, rowsOf, toLabel } from './aggregate.js'
import { rowAmounts } from './amounts.js'
import { ruleOf } from './envelopeAccounts.js'
import { rule } from './estateRules.js'
import { usageOwner } from './usageWealth.js'

export const REGIMES = ['estate', 'residence', 'lifeInsurance', 'dutreil', 'notMine']
/** Groupe de chaque régime : dans la succession, hors succession, régime à part ; null : laissé de côté. */
export const REGIME_GROUP = { estate: 'inside', residence: 'inside', lifeInsurance: 'outside', dutreil: 'special', notMine: null }
export const GROUPS = ['inside', 'outside', 'special']
/** Au plus 300 lignes réglées et 50 contrats d'assurance vie (le même plafond que le serveur). */
export const MAX_REGIMES = 300
export const MAX_CONTRACTS = 50
const KEY_LENGTH = 200

const isRealEstate = (asset) => /real\s*estate|immobilier/i.test(String(asset ?? ''))

/** Clé d'une ligne : son enveloppe et son nom (200 caractères au plus). */
export const lineKey = (envelope, name) => `${envelope}|${name}`.slice(0, KEY_LENGTH)

/** Régime par défaut d'une ligne. */
export function defaultRegime({ envelope = '', usageRealEstate = false }) {
  if (ruleOf(envelope)?.kind === 'lifeInsurance') return 'lifeInsurance'
  if (usageRealEstate) return 'residence'
  return 'estate'
}

/**
 * Lignes de `portfolio` (montants nets de la devise d'affichage), regroupées par enveloppe et nom (Instrument, sinon
 * Sub Asset, sinon Asset) : [{ key, name, envelope, asset, value, gross, auto, regime }], de la plus grosse à la plus
 * petite en valeur absolue. `gross` : sa valeur avant les dettes (l'abattement de la résidence se calcule dessus). `auto` : le régime par défaut ; `regime` : celui choisi dans `overrides` (assetRegimes), sinon
 * `auto`. [] sans colonne de montants.
 */
export function assetLines(portfolio, names, overrides = {}) {
  const columns = portfolio?.columns ?? []
  const value = findColumn(columns, ['Assets Master Currency'])
  if (!value) return []
  const envelopeCol = findColumn(columns, ['Envelope'])
  const instrumentCol = findColumn(columns, ['Instrument'])
  const subCol = findColumn(columns, ['Sub Asset'])
  const assetCol = findColumn(columns, ['Asset'])
  const ownerOf = usageOwner(portfolio, names)
  const amountsOf = rowAmounts(portfolio)
  const lines = new Map()
  for (const row of rowsOf(portfolio)) {
    const { assets, debts } = amountsOf(row)
    const envelope = envelopeCol ? toLabel(row[envelopeCol], '') : ''
    const asset = assetCol ? toLabel(row[assetCol], '') : ''
    const name = (instrumentCol && toLabel(row[instrumentCol], '')) || (subCol && toLabel(row[subCol], '')) || asset
    const key = lineKey(envelope, name)
    const owner = ownerOf(row)
    const line = lines.get(key) ?? { key, name, envelope, asset, value: 0, gross: 0, usageRealEstate: false }
    line.value += assets + debts
    line.gross += assets
    if (owner && isRealEstate(owner.asset)) line.usageRealEstate = true
    lines.set(key, line)
  }
  return [...lines.values()]
    .filter((line) => line.value !== 0)
    .map(({ usageRealEstate, ...line }) => {
      const auto = defaultRegime({ envelope: line.envelope, usageRealEstate })
      const chosen = overrides[line.key]
      return { ...line, auto, regime: REGIMES.includes(chosen) ? chosen : auto }
    })
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
}

/**
 * Lignes (montants en euros) et réglages -> ce que `succession` attend : { estate, residence, residenceGross, dutreil,
 * insurance } ; `residence` : nette de son prêt ; `residenceGross` : avant lui (base de l'abattement de 20 %).
 * `share` (0 à 1) : ta part de ce qui est dans la succession ; un contrat d'assurance vie compte en entier (tu en es
 * l'assuré). `contracts` : réglages de chaque contrat (profil insurance : { after70, after70Value,
 * beneficiaries }), par enveloppe.
 */
export function assetTotals(lines, { share = 1, contracts = {} } = {}) {
  let estate = 0
  let residence = 0
  let residenceGross = 0
  let dutreil = 0
  const insured = new Map()
  for (const line of lines) {
    if (line.regime === 'notMine') continue
    if (line.regime === 'lifeInsurance') {
      const name = line.envelope || line.key
      insured.set(name, (insured.get(name) ?? 0) + line.value)
      continue
    }
    estate += line.value * share
    if (line.regime === 'residence') {
      residence += line.value * share
      residenceGross += (line.gross ?? Math.max(line.value, 0)) * share
    }
    if (line.regime === 'dutreil') dutreil += line.value * share
  }
  const insurance = [...insured].map(([key, value]) => ({
    key,
    value,
    after70: contracts[key]?.after70 ?? 0,
    after70Value: contracts[key]?.after70Value ?? null,
    beneficiaries: contracts[key]?.beneficiaries ?? 'children',
  }))
  return { estate, residence, residenceGross, dutreil, insurance }
}

/**
 * Droits qu'entraîne chaque ligne (en euros), d'après le résultat de `succession` : les droits de succession répartis
 * au prorata de ce que chaque ligne ajoute à la valeur déclarée (résidence : 20 % de moins sur sa valeur, avant le prêt, si ta famille l'occupe ;
 * Dutreil : 25 % ; assurance vie : ses primes après 70 ans au-delà de l'abattement), et l'impôt de l'article 990 I de
 * chaque contrat, réparti entre ses lignes selon leur valeur. Map clé -> droits ; une ligne de dette en retire.
 */
export function lineTaxes(lines, { share = 1 } = {}, result) {
  const taxes = new Map()
  if (!result?.heirs) return taxes
  const dutreilRate = rule('fr.dutreil.exemption', { date: result.today, proposed: result.proposed })
  const declared = new Map()
  let total = 0
  const contracts = new Map((result.contracts ?? []).map((contract) => [contract.key, contract]))
  const contractValue = new Map()
  for (const line of lines) {
    if (line.regime === 'lifeInsurance') {
      const name = line.envelope || line.key
      contractValue.set(name, (contractValue.get(name) ?? 0) + line.value)
    }
  }
  for (const line of lines) {
    let part = 0
    if (line.regime === 'estate') part = line.value * share
    else if (line.regime === 'residence') part = (line.value - (result.cut > 0 ? result.cutRate * (line.gross ?? Math.max(line.value, 0)) : 0)) * share
    else if (line.regime === 'dutreil') part = line.value * share * (1 - dutreilRate)
    else if (line.regime === 'lifeInsurance') {
      const name = line.envelope || line.key
      const contract = contracts.get(name)
      const weight = contractValue.get(name) ? line.value / contractValue.get(name) : 0
      part = (contract?.taxable757 ?? 0) * weight
    }
    declared.set(line.key, part)
    total += part
  }
  for (const line of lines) {
    let tax = total > 0 ? (result.estateTax * declared.get(line.key)) / total : 0
    if (line.regime === 'lifeInsurance') {
      const name = line.envelope || line.key
      const weight = contractValue.get(name) ? line.value / contractValue.get(name) : 0
      tax += (contracts.get(name)?.tax990 ?? 0) * weight
    }
    taxes.set(line.key, tax)
  }
  return taxes
}

/**
 * Lignes regroupées par enveloppe, pour le dossier de transmission : [{ envelope, count, value, regimes }] (régimes
 * présents, dans l'ordre de REGIMES), de la plus grosse à la plus petite ; une ligne sans enveloppe va dans ''.
 */
export function envelopeGroups(lines) {
  const groups = new Map()
  for (const line of lines) {
    const group = groups.get(line.envelope) ?? { envelope: line.envelope, count: 0, value: 0, regimes: new Set() }
    group.count += 1
    group.value += line.value
    group.regimes.add(line.regime)
    groups.set(line.envelope, group)
  }
  return [...groups.values()]
    .map((group) => ({ ...group, regimes: REGIMES.filter((regime) => group.regimes.has(regime)) }))
    .sort((a, b) => b.value - a.value)
}
