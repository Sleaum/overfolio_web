// Models > Estate : ta succession selon ta famille, d'après les règles françaises de lib/estateRules.js. Montants en
// euros (la page convertit depuis et vers la devise d'affichage). Une information chiffrée, pas un conseil : le notaire
// reste celui qui valide. Fonctions pures, testées dans tests/estate.test.js.
//
// - Qui reçoit quoi (devolution) : la réserve des enfants (1/2, 2/3, 3/4), les droits du conjoint (1/4 en pleine
//   propriété, ou tout en usufruit si tous les enfants sont communs ; avec une donation au dernier vivant, la quotité
//   disponible, 1/4 et 3/4 en usufruit, ou tout en usufruit), le partenaire de PACS par testament seulement.
// - Ce que chacun paie (succession) : conjoint et partenaire exonérés ; chaque enfant, après 100 000 € d'abattement
//   (plus 159 325 € en situation de handicap), le barème en ligne directe ; l'usufruit et la nue-propriété évalués
//   selon l'âge du conjoint (article 669) ; 20 % de moins sur la résidence principale si ton conjoint, ton partenaire
//   ou un enfant mineur ou handicapé l'occupe.

import { usageOwner } from './usageWealth.js'
import { findColumn, rowsOf, toNumber } from './aggregate.js'
import { amountTable } from './amounts.js'
import { rule } from './estateRules.js'

/** Situations de famille, dans l'ordre du choix. */
export const STATUSES = ['single', 'married', 'pacs']
/** Au plus 10 enfants (le même plafond que le serveur). */
export const MAX_CHILDREN = 10
/** Âge de la majorité. */
export const ADULT_AGE = 18

const round2 = (value) => Math.round(value * 100) / 100

/** Droits sur `taxable` d'après `brackets` ([plafond ou null, taux], dans l'ordre), au centime. */
export function bracketTax(taxable, brackets) {
  let tax = 0
  let low = 0
  for (const [high, rate] of brackets) {
    if (taxable <= low) break
    const top = high === null ? taxable : Math.min(taxable, high)
    tax += (top - low) * rate
    if (high === null) break
    low = high
  }
  return round2(tax)
}

/** Valeur de l'usufruit (part de la pleine propriété) pour un usufruitier de `age` ans (article 669). */
export function usufructShare(age, options) {
  for (const [under, share] of rule('fr.usufruct.scale', options)) if (under === null || age < under) return share
  return 0
}

/** Réserve héréditaire de `count` enfants (part du patrimoine qui leur revient forcément). */
export function reserveShare(count, options) {
  if (count <= 0) return 0
  const shares = rule('fr.reserve', options)
  return shares[Math.min(count, shares.length) - 1]
}

/** Options du conjoint marié : sans testament, 1/4 ou l'usufruit (enfants tous communs) ; avec une donation au dernier vivant, trois. */
export function spouseOptions({ status, children = [], lastSurvivor = false }) {
  if (status !== 'married' || !children.length) return []
  if (lastSurvivor) return ['available', 'mixed', 'usufruct']
  return children.every((child) => child.common !== false) ? ['quarter', 'usufruct'] : ['quarter']
}

/**
 * Qui reçoit quoi, en parts du patrimoine : { option, options, spouse: { full, usufruct }, children: { full, bare }
 * (pour tous les enfants ensemble), note }. `note` : 'noParents' (marié sans enfant : on suppose que tes parents ne
 * sont plus là), 'noWill' (pacsé sans testament : ton partenaire ne reçoit rien). null quand la page ne sait pas
 * calculer : sans conjoint, partenaire avec testament ni enfant (parents, frères et sœurs : d'autres règles).
 */
export function devolution({ status = 'single', children = [], lastSurvivor = false, will = false, spouseOption = null }, options) {
  const count = children.length
  const choices = spouseOptions({ status, children, lastSurvivor })
  const option = choices.includes(spouseOption) ? spouseOption : (choices[0] ?? null)
  const spouse = { full: 0, usufruct: 0 }
  const kids = { full: 0, bare: 0 }
  let note = status === 'pacs' && !will ? 'noWill' : null
  if (!count) {
    if (status === 'married') {
      spouse.full = 1
      note = 'noParents'
    } else if (status === 'pacs' && will) {
      spouse.full = 1
    } else {
      return null
    }
  } else if (status === 'married') {
    const quarter = rule('fr.spouse.legal', options)
    const available = 1 - reserveShare(count, options)
    if (option === 'quarter') {
      spouse.full = quarter
      kids.full = 1 - quarter
    } else if (option === 'usufruct') {
      spouse.usufruct = 1
      kids.bare = 1
    } else if (option === 'available') {
      spouse.full = available
      kids.full = 1 - available
    } else {
      spouse.full = quarter
      spouse.usufruct = 1 - quarter
      kids.bare = 1 - quarter
    }
  } else if (status === 'pacs' && will) {
    const available = 1 - reserveShare(count, options)
    spouse.full = available
    kids.full = 1 - available
  } else {
    kids.full = 1
  }
  return { option, options: choices, spouse, children: kids, note }
}

/**
 * Réglages de la page (profil estate) et patrimoine -> paramètres de `succession`. `wealth` : patrimoine net en
 * euros ; `residence` : ta résidence principale (nette de son prêt), en euros ; `today` : AAAA-MM-JJ.
 */
export function estateParams(settings, { wealth, residence = 0, today }) {
  const year = Number(today.slice(0, 4))
  const share = (settings.share ?? 100) / 100
  const status = settings.status ?? 'single'
  return {
    estate: wealth * share,
    residence: Math.max(0, residence) * share,
    status,
    children: (settings.children ?? []).map((child) => ({
      ...child,
      minor: typeof child.birthYear === 'number' && year - child.birthYear < ADULT_AGE,
    })),
    spouseAge: status !== 'single' && typeof settings.spouseBirthYear === 'number' ? year - settings.spouseBirthYear : null,
    spouseOption: settings.spouseOption ?? null,
    lastSurvivor: status === 'married' && Boolean(settings.lastSurvivor),
    will: status === 'pacs' && Boolean(settings.will),
    today,
  }
}

/**
 * Ta succession aujourd'hui. Renvoie { reason } quand elle ne se calcule pas : 'noEstate' (patrimoine nul ou
 * négatif), 'outOfScope' (voir devolution), 'spouseAge' (l'usufruit demande l'année de naissance du conjoint).
 * Sinon { estate, residence, cutRate, cut, base, usufruct, devolution, occupied, heirs, tax, net, rate } :
 * - `residence` : la résidence comptée (au plus le patrimoine) ; `cutRate` : 20 % ; `cut` : ce que l'abattement sur la
 *   résidence principale retire (0 si personne ne l'occupe : `occupied`) ; `base` : estate − cut (la valeur déclarée) ;
 * - `usufruct` : valeur de l'usufruit (part de la pleine propriété, 0 sans usufruit) ;
 * - `heirs` : [{ key ('spouse', 'child-0'…), kind ('spouse', 'partner', 'child'), index, share, received (valeur
 *   reçue, avant l'abattement sur la résidence), allowance, taxable, tax, rate (droits / reçu), net }] ;
 * - `tax`, `net`, `rate` : pour toute la succession.
 */
export function succession({ estate, residence = 0, status, children = [], spouseAge = null, spouseOption, lastSurvivor, will, today, proposed = false }) {
  const options = { date: today, proposed }
  if (!(estate > 0)) return { reason: 'noEstate' }
  const dev = devolution({ status, children, lastSurvivor, will, spouseOption }, options)
  if (!dev) return { reason: 'outOfScope' }
  if (dev.spouse.usufruct > 0 && spouseAge === null) return { reason: 'spouseAge', devolution: dev }
  const usufruct = dev.spouse.usufruct > 0 ? usufructShare(spouseAge, options) : 0
  const occupied = status !== 'single' || children.some((child) => child.minor || child.disabled)
  const counted = Math.min(Math.max(residence, 0), estate)
  const cutRate = rule('fr.residence.cut', options)
  const cut = occupied ? cutRate * counted : 0
  const base = estate - cut
  const brackets = rule('fr.directLine.brackets', options)

  const heirs = []
  const spouseShare = dev.spouse.full + dev.spouse.usufruct * usufruct
  if (spouseShare > 0) {
    const received = estate * spouseShare
    heirs.push({ key: 'spouse', kind: status === 'married' ? 'spouse' : 'partner', index: null, share: spouseShare, received, allowance: null, taxable: 0, tax: 0, rate: 0, net: received })
  }
  const count = children.length
  children.forEach((child, index) => {
    const share = (dev.children.full + dev.children.bare * (1 - usufruct)) / count
    const received = estate * share
    const allowance = rule('fr.directLine.allowance', options) + (child.disabled ? rule('fr.disabled.allowance', options) : 0)
    const taxable = Math.max(0, base * share - allowance)
    const tax = bracketTax(taxable, brackets)
    heirs.push({ key: `child-${index}`, kind: 'child', index, share, received, allowance, taxable, tax, rate: received > 0 ? tax / received : 0, net: received - tax })
  })
  const tax = round2(heirs.reduce((sum, heir) => sum + heir.tax, 0))
  return { estate, residence: counted, cutRate, cut, base, usufruct, devolution: dev, occupied, heirs, tax, net: estate - tax, rate: tax / estate }
}

/**
 * Les droits de la même succession avec 1 à `max` enfants (tous communs, sans handicap) : [{ count, tax, rate,
 * perChild }] ; tax null quand elle ne se calcule pas (voir succession).
 */
export function taxByChildren(params, max = 5) {
  return Array.from({ length: max }, (_, k) => {
    const count = k + 1
    const result = succession({ ...params, children: Array.from({ length: count }, () => ({ common: true })) })
    if (!result.heirs) return { count, tax: null, rate: null, perChild: null }
    const kids = result.heirs.filter((heir) => heir.kind === 'child')
    return { count, tax: result.tax, rate: result.rate, perChild: kids.length ? kids[0].net : null }
  })
}

/**
 * Ta résidence principale dans `portfolio` (montants de la devise d'affichage) : ton immobilier d'usage (usageOwner :
 * type d'actif real estate ou immobilier), net de son prêt. 0 sans immobilier d'usage.
 */
export function residenceValue(portfolio, names) {
  if (!portfolio?.columns) return 0
  const value = findColumn(portfolio.columns, ['Assets Master Currency'])
  if (!value) return 0
  const ownerOf = usageOwner(portfolio, names)
  let total = 0
  for (const row of rowsOf(amountTable(portfolio, 'net'))) {
    const owner = ownerOf(row)
    if (!owner) continue
    const type = String(owner.asset ?? '').toLowerCase()
    if (type.includes('real estate') || type.includes('realestate') || type.includes('immobilier')) total += toNumber(row[value]) || 0
  }
  return Math.max(0, total)
}
