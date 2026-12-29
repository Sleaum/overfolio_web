// Règles françaises de la page Taxes, en euros, par année de REVENUS (l'impôt se paie l'année suivante) : barème de
// l'impôt sur le revenu, quotient familial, décote, déduction de 10 %, et taux des placements. Fonctions pures, testées
// dans tests/taxRules.test.js.
//
// À revoir chaque année : une entrée de plus dans YEARS. `provisional` : loi pas encore promulguée, ou montants que
// l'administration n'a pas encore publiés ; la page le dit.
// - 2025 : loi de finances pour 2026 (art. 4), brochure pratique 2026 de la DGFiP ;
// - 2026 : loi de finances pour 2027, adoptée le 18 décembre 2026 ; minimum et plafond des 10 % sur les salaires : estimés,
//   relevés comme le barème.
//
// Hors calcul, écrit sur la page : revenus fonciers, parent isolé et autres demi-parts à plafond propre, contribution
// sur les hauts revenus, CSG déductible, pertes des années d'avant.

const RATES = [0, 0.11, 0.3, 0.41, 0.45]

export const YEARS = {
  2025: {
    limits: [11600, 29579, 84577, 181917],
    decote: { single: 897, couple: 1483, rate: 0.4525 },
    halfPart: 1807,
    salary: { min: 509, max: 14555 },
    pension: { min: 454, max: 4439 },
    gainsSocial: 0.186, // plus-values : 18,6 % dès les revenus de 2025
    incomeSocial: 0.172, // dividendes et intérêts versés en 2025
    provisional: false,
  },
  2026: {
    limits: [11855, 30230, 86438, 185919],
    decote: { single: 915, couple: 1513, rate: 0.4525 },
    halfPart: 1847,
    salary: { min: 520, max: 14875 },
    pension: { min: 464, max: 1000 },
    gainsSocial: 0.186,
    incomeSocial: 0.186,
    provisional: true,
  },
}

export const TAX_COUNTRIES = ['FR']

/** Part d'impôt sur le revenu de la flat tax (PFU). */
export const FLAT_RATE = 0.128
/** Abattement sur les dividendes au barème. */
export const DIVIDEND_ALLOWANCE = 0.4
/** Ventes de cryptos de l'année sans impôt jusqu'à ce total. */
export const CRYPTO_EXEMPT_SALES = 305
/** Assurance vie : prélèvements sociaux, et après 8 ans taux d'impôt et abattement par an. */
export const LIFE_INSURANCE = { social: 0.172, reduced: 0.075, allowance: { single: 4600, couple: 9200 } }

/** Règles d'une année de revenus, ou null si le site ne les connaît pas (années d'avant 2025, année à venir). */
export const rulesOf = (year) => YEARS[year] ?? null
/** Les règles les plus récentes (« si tu vendais aujourd'hui »). */
export const latestRules = () => YEARS[Math.max(...Object.keys(YEARS).map(Number))]

const clamp = (value, low, high) => Math.min(Math.max(value, low), high)

/** Salaire après frais : les frais réels s'ils sont saisis, sinon 10 % (avec un minimum et un plafond). */
export function netSalary(salary, costs, rules) {
  if (!(salary > 0)) return 0
  const cut = costs > 0 ? costs : clamp(salary * 0.1, rules.salary.min, rules.salary.max)
  return Math.max(0, salary - cut)
}

/** Pensions du foyer après la déduction de 10 % : minimum par personne, plafond pour le foyer. */
export function netPensions(pensions, rules) {
  const known = pensions.filter((amount) => amount > 0)
  const total = known.reduce((sum, amount) => sum + amount, 0)
  const cut = known.reduce((sum, amount) => sum + Math.min(amount, Math.max(amount * 0.1, rules.pension.min)), 0)
  return Math.max(0, total - Math.min(cut, rules.pension.max))
}

/** Revenu net imposable du foyer d'après la saisie d'une année (lib/taxSettings.js) ; null si aucun revenu n'est saisi. */
export function taxableIncome(entry, rules) {
  const keys = ['salary1', 'salary2', 'pension1', 'pension2']
  if (!entry || !rules || keys.every((key) => entry[key] === undefined || entry[key] === null)) return null
  const couple = entry.situation === 'couple'
  const salaries = netSalary(entry.salary1, entry.costs1, rules) + (couple ? netSalary(entry.salary2, entry.costs2, rules) : 0)
  return salaries + netPensions([entry.pension1 ?? 0, couple ? (entry.pension2 ?? 0) : 0], rules)
}

/** Impôt du barème pour une part. */
function bracketTax(income, limits) {
  let tax = 0
  let from = 0
  for (const [index, rate] of RATES.entries()) {
    const to = limits[index] ?? Infinity
    if (income > from) tax += (Math.min(income, to) - from) * rate
    from = to
  }
  return tax
}

/** Nombre de parts sans personne à charge : 1 seul, 2 en couple. */
export const baseParts = (couple) => (couple ? 2 : 1)

/**
 * Impôt sur le revenu d'un foyer : { tax, bracket (taux de la dernière tranche), capped (avantage des parts plafonné),
 * decote }. Barème par part, avantage des demi-parts en plus plafonné, puis décote.
 */
export function incomeTax(income, { parts, couple }, rules) {
  const base = baseParts(couple)
  const shares = Math.max(base, parts || base)
  const amount = Math.max(0, income)
  const full = bracketTax(amount / shares, rules.limits) * shares
  const floor = bracketTax(amount / base, rules.limits) * base - (shares - base) * 2 * rules.halfPart
  const gross = Math.max(full, floor)
  const { rate, single, couple: together } = rules.decote
  const decote = clamp((couple ? together : single) - gross * rate, 0, gross)
  const capped = floor > full
  const quotient = amount / (capped ? base : shares)
  const index = rules.limits.findIndex((limit) => quotient <= limit)
  return { tax: gross - decote, bracket: RATES[index === -1 ? RATES.length - 1 : index], capped, decote }
}
