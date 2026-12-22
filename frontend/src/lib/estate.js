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
//   ou un enfant mineur ou handicapé l'occupe ; 75 % de moins sur des parts sous pacte Dutreil.
// - L'assurance vie, hors succession : par bénéficiaire, 152 500 € puis 20 % et 31,25 % sur les primes versées avant
//   70 ans (990 I) ; les primes après 70 ans, au-delà de 30 500 € pour tous, entrent dans la part taxée de chacun
//   (757 B), et leurs gains sont exonérés ; conjoint et partenaire exonérés.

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

/** Années de rappel des donations : une donation de moins de 15 ans réduit l'abattement de la succession. */
export const RECALL_YEARS = 15

/** "AAAA-MM-JJ" décalé de `years` ans (le 29 février devient le 28). */
export function shiftYears(iso, years) {
  const [y, m, d] = iso.split('-').map(Number)
  const day = m === 2 && d === 29 ? 28 : d
  return `${y + years}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * Abattement déjà pris par tes donations au titre de l'abattement (`kind` 'allowance'), dans les 15 ans avant `date` :
 * { 'child-0': montant… }. Les dons exonérés (don familial, logement) ne le réduisent pas.
 */
export function allowanceUsedAt(gifts = [], date) {
  const from = shiftYears(date, -RECALL_YEARS)
  const used = {}
  for (const gift of gifts) {
    if (gift.kind !== 'allowance' || !gift.to || !gift.date || gift.date <= from || gift.date > date) continue
    used[gift.to] = (used[gift.to] ?? 0) + (gift.amount ?? 0)
  }
  return used
}

/**
 * Réglages de la page (profil estate) et patrimoine -> paramètres de `succession`. `totals` : assetTotals de
 * lib/estateAssets.js (en euros : estate, residence, residenceGross, dutreil, insurance) ; `today` : AAAA-MM-JJ. Tes donations de
 * moins de 15 ans (profil gifts) réduisent l'abattement de chaque enfant (`allowanceUsed`) ; `proposed` : avec les
 * règles en discussion (profil proposed).
 */
export function estateParams(settings, { totals, today }) {
  const year = Number(today.slice(0, 4))
  const status = settings.status ?? 'single'
  return {
    estate: totals.estate,
    residence: Math.max(0, totals.residence ?? 0),
    residenceGross: Math.max(0, totals.residenceGross ?? totals.residence ?? 0),
    dutreil: Math.max(0, totals.dutreil ?? 0),
    insurance: totals.insurance ?? [],
    status,
    children: (settings.children ?? []).map((child) => ({
      ...child,
      minor: typeof child.birthYear === 'number' && year - child.birthYear < ADULT_AGE,
    })),
    spouseAge: status !== 'single' && typeof settings.spouseBirthYear === 'number' ? year - settings.spouseBirthYear : null,
    spouseOption: settings.spouseOption ?? null,
    lastSurvivor: status === 'married' && Boolean(settings.lastSurvivor),
    will: status === 'pacs' && Boolean(settings.will),
    allowanceUsed: allowanceUsedAt(settings.gifts ?? [], today),
    proposed: Boolean(settings.proposed),
    today,
  }
}

/**
 * Bénéficiaires d'un contrat d'assurance vie : { 'spouse' | 'child-0'… : part }. Sans enfant, ton conjoint ou ton
 * partenaire ; sans conjoint, tes enfants (succession ne calcule rien sans l'un ni l'autre).
 */
export function beneficiaryShares(choice, { hasSpouse, count }) {
  if ((choice === 'spouse' && hasSpouse) || !count) return { spouse: 1 }
  const kids = (part) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`child-${i}`, part / count]))
  if (choice === 'half' && hasSpouse) return { spouse: 0.5, ...kids(0.5) }
  return kids(1)
}

const add = (map, key, value) => map.set(key, (map.get(key) ?? 0) + value)

/**
 * Ta succession aujourd'hui, et ton assurance vie. Paramètres (estateParams) : `estate` (ce qui est dans la
 * succession, ta part), `residence` et `dutreil` (la part de `estate` qui est ta résidence principale, nette de son prêt,
 * tes parts sous pacte Dutreil), `residenceGross` (la valeur de la résidence avant le prêt : l'abattement de 20 % porte
 * sur elle, article 764 bis, et le prêt se déduit ensuite en entier), `insurance` ([{ key, value, after70, after70Value, beneficiaries }] : chaque
 * contrat ; `after70Value` : ce que valent aujourd'hui ses primes d'après 70 ans, gains compris, à défaut les primes), la famille, et
 * `allowanceUsed` (abattement déjà pris par des donations de moins de 15 ans, par enfant : allowanceUsedAt).
 * Renvoie { reason } quand elle ne se calcule pas : 'noEstate' (rien à transmettre), 'outOfScope' (voir devolution),
 * 'spouseAge' (l'usufruit demande l'année de naissance du conjoint). Sinon :
 * - `estate`, `insurance`, `transmitted` (les deux) ;
 * - `residence` (sa valeur avant le prêt), `cutRate`, `cut` (0 si personne de ta famille ne l'occupe : `occupied`) ; `dutreil`,
 *   `dutreilCut` (75 % exonérés) ; `base` : estate − cut − dutreilCut (la valeur déclarée) ; `usufruct` ;
 * - `heirs` : [{ key ('spouse', 'child-0'…), kind ('spouse', 'partner', 'child'), index, share,
 *   received (succession, avant les abattements sur la valeur), insurance (assurance vie reçue), allowance, taxable,
 *   estateTax (droits de succession, primes après 70 ans comprises), insuranceTax (article 990 I), tax (les deux),
 *   rate (droits / tout ce qui est reçu), net }] ;
 * - `contracts` : [{ key, value, after70, tax990, taxable757 }] (pour répartir les droits par ligne) ;
 * - `estateTax`, `insuranceTax`, `tax`, `net`, `rate` : pour tout ce qui est transmis.
 */
export function succession({ estate = 0, residence = 0, residenceGross = residence, dutreil = 0, insurance = [], status = 'single', children = [], spouseAge = null, spouseOption = null, lastSurvivor = false, will = false, allowanceUsed = {}, today, proposed = false }) {
  const options = { date: today, proposed }
  const inEstate = Math.max(0, estate)
  const contracts = insurance.map((contract) => {
    const value = Math.max(0, contract.value)
    const premiums = Math.max(0, contract.after70 ?? 0)
    // Ce que valent aujourd'hui les primes versées après 70 ans, gains compris : hors de l'article 990 I
    const after70Value = premiums > 0 ? Math.min(contract.after70Value ?? premiums, value) : 0
    return { ...contract, value, after70: Math.min(premiums, after70Value), after70Value }
  })
  const insured = contracts.reduce((sum, contract) => sum + contract.value, 0)
  if (!(inEstate > 0) && !(insured > 0)) return { reason: 'noEstate' }
  const dev = devolution({ status, children, lastSurvivor, will, spouseOption }, options)
  if (!dev) return { reason: 'outOfScope' }
  if (dev.spouse.usufruct > 0 && spouseAge === null) return { reason: 'spouseAge', devolution: dev }
  const usufruct = dev.spouse.usufruct > 0 ? usufructShare(spouseAge, options) : 0
  const occupied = status !== 'single' || children.some((child) => child.minor || child.disabled)
  const counted = Math.max(residenceGross, 0)
  const cutRate = rule('fr.residence.cut', options)
  const cut = occupied ? cutRate * counted : 0
  const dutreilCounted = Math.min(Math.max(dutreil, 0), inEstate)
  const dutreilCut = rule('fr.dutreil.exemption', options) * dutreilCounted
  const base = Math.max(0, inEstate - cut - dutreilCut)
  const brackets = rule('fr.directLine.brackets', options)
  const hasSpouse = status === 'married' || status === 'pacs'
  const count = children.length

  // Assurance vie : part de chaque bénéficiaire, avant 70 ans (990 I), primes après 70 ans (757 B) et leurs gains, exonérés
  const before70 = new Map()
  const after70 = new Map()
  const gains70 = new Map()
  const perContract = contracts.map((contract) => ({ contract, shares: beneficiaryShares(contract.beneficiaries, { hasSpouse, count }) }))
  for (const { contract, shares } of perContract) {
    for (const [key, part] of Object.entries(shares)) {
      add(before70, key, part * (contract.value - contract.after70Value))
      add(after70, key, part * contract.after70)
      add(gains70, key, part * (contract.after70Value - contract.after70))
    }
  }
  const exempt = (key) => key === 'spouse'
  const taxedAfter70 = [...after70].reduce((sum, [key, amount]) => sum + (exempt(key) ? 0 : amount), 0)
  const allowance757 = rule('fr.insurance.after70.allowance', options)
  /** Primes après 70 ans d'un bénéficiaire au-delà de sa part de l'abattement (réparti au prorata). */
  const taxable757 = (key) => {
    const amount = after70.get(key) ?? 0
    if (exempt(key) || !amount) return 0
    return Math.max(0, amount - (allowance757 * amount) / taxedAfter70)
  }
  const law990 = rule('fr.insurance.before70', options)
  const tax990 = (key) => (exempt(key) ? 0 : bracketTax(Math.max(0, (before70.get(key) ?? 0) - law990.allowance), law990.brackets))

  const heirs = []
  const insuranceOf = (key) => (before70.get(key) ?? 0) + (after70.get(key) ?? 0) + (gains70.get(key) ?? 0)
  const finish = (heir) => {
    const tax = round2(heir.estateTax + heir.insuranceTax)
    const total = heir.received + heir.insurance
    return { ...heir, tax, rate: total > 0 ? tax / total : 0, net: total - tax }
  }
  const spouseShare = dev.spouse.full + dev.spouse.usufruct * usufruct
  if (hasSpouse && (spouseShare > 0 || insuranceOf('spouse') > 0)) {
    heirs.push(
      finish({ key: 'spouse', kind: status === 'married' ? 'spouse' : 'partner', index: null, share: spouseShare, received: inEstate * spouseShare, insurance: insuranceOf('spouse'), allowance: null, taxable: 0, estateTax: 0, insuranceTax: 0 }),
    )
  }
  children.forEach((child, index) => {
    const key = `child-${index}`
    const share = (dev.children.full + dev.children.bare * (1 - usufruct)) / count
    const own = Math.max(0, rule('fr.directLine.allowance', options) - (allowanceUsed[key] ?? 0))
    const allowance = own + (child.disabled ? rule('fr.disabled.allowance', options) : 0)
    const taxable = Math.max(0, base * share + taxable757(key) - allowance)
    heirs.push(
      finish({ key, kind: 'child', index, share, received: inEstate * share, insurance: insuranceOf(key), allowance, taxable, estateTax: bracketTax(taxable, brackets), insuranceTax: tax990(key) }),
    )
  })

  // Par contrat : son impôt 990 I (la part de chaque bénéficiaire) et ses primes après 70 ans taxables
  const contractsOut = perContract.map(({ contract, shares }) => {
    let tax = 0
    let taxable = 0
    for (const [key, part] of Object.entries(shares)) {
      const own = part * (contract.value - contract.after70Value)
      const all = before70.get(key) ?? 0
      if (all > 0) tax += (tax990(key) * own) / all
      const after = part * contract.after70
      const allAfter = after70.get(key) ?? 0
      if (allAfter > 0) taxable += (taxable757(key) * after) / allAfter
    }
    return { key: contract.key, value: contract.value, after70: contract.after70, tax990: tax, taxable757: taxable }
  })

  const estateTax = round2(heirs.reduce((sum, heir) => sum + heir.estateTax, 0))
  const insuranceTax = round2(heirs.reduce((sum, heir) => sum + heir.insuranceTax, 0))
  const tax = round2(estateTax + insuranceTax)
  const transmitted = inEstate + insured
  return {
    estate: inEstate,
    insurance: insured,
    transmitted,
    residence: counted,
    cutRate,
    cut,
    dutreil: dutreilCounted,
    dutreilCut,
    base,
    usufruct,
    devolution: dev,
    occupied,
    heirs,
    contracts: contractsOut,
    estateTax,
    insuranceTax,
    tax,
    net: transmitted - tax,
    rate: tax / transmitted,
    today,
    proposed,
  }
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
