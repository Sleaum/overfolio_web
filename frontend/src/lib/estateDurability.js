// Models > Estate, « Durabilité » (components/estate/EstateDurability.vue) : ce que devient ton patrimoine sur deux
// générations, et combien de temps chaque enfant peut vivre comme toi avec ce qu'il reçoit. En monnaie d'aujourd'hui.
// - deux générations : ta succession d'aujourd'hui, puis celle de chaque enfant à ses propres enfants (mêmes règles,
//   sans rendement ni dépense entre les deux) ;
// - niveau de vie : avec tes dépenses par an, les années que couvre ce que reçoit chaque enfant, le rendement réel
//   qu'il lui faut pour qu'elles durent jusqu'à ses 90 ans, celui pour vivre des seuls revenus, et la part des
//   trajectoires de Monte-Carlo (lib/withdrawals.js) où le capital tient jusque-là.
// Fonctions pures, testées dans tests/estateDurability.test.js.

import { succession } from './estate.js'
import { simulateWithdrawals } from './withdrawals.js'

/** Âge jusqu'où chaque enfant doit pouvoir vivre de ce qu'il reçoit ; durée sans année de naissance. */
export const LIFE_AGE = 90
export const DEFAULT_YEARS = 40
/** Petits-enfants par enfant quand tu n'en as pas indiqué. */
export const DEFAULT_GRANDCHILDREN = 2
/** Portefeuille d'un héritier pour la simulation : rendement et volatilité par an (un portefeuille équilibré). */
export const HEIR_PORTFOLIO = { mu: 0.05, sigma: 0.12 }
/** Gouvernance familiale : les points suivis (profil estate.governance). */
export const GOVERNANCE = ['charter', 'decisions', 'education', 'meeting']

/**
 * Deux générations : { today, first: { tax, net }, second: { tax, net }, perChild } (euros). La seconde succession :
 * chaque enfant transmet ce qu'il a reçu à `grandchildren` enfants à lui, célibataire, aux règles d'aujourd'hui.
 * null quand ta succession ne se calcule pas.
 */
export function twoGenerations(params, result, grandchildren = DEFAULT_GRANDCHILDREN) {
  if (!result?.heirs) return null
  const kids = result.heirs.filter((heir) => heir.kind === 'child')
  let secondTax = 0
  let secondNet = 0
  for (const kid of kids) {
    const next = succession({
      estate: kid.net,
      status: 'single',
      children: Array.from({ length: Math.max(1, grandchildren) }, () => ({ common: true })),
      today: params.today,
      proposed: params.proposed,
    })
    secondTax += next.heirs ? next.tax : 0
    secondNet += next.heirs ? next.net : kid.net
  }
  // Ce qui va à ton conjoint ne passe pas par tes enfants ici : il reste dans la famille, compté tel quel
  const others = result.heirs.filter((heir) => heir.kind !== 'child').reduce((sum, heir) => sum + heir.net, 0)
  return {
    today: result.transmitted,
    first: { tax: result.tax, net: result.net },
    second: { tax: secondTax, net: secondNet + others },
    perChild: kids.length ? kids.reduce((sum, kid) => sum + kid.net, 0) / kids.length : 0,
  }
}

/**
 * Rendement réel par an qu'il faut pour que `capital` paie `expenses` chaque année pendant `years` ans (annuité) :
 * 0 si le capital suffit sans rendement ; null au-delà de 100 %.
 */
export function requiredReturn(capital, expenses, years) {
  if (!(expenses > 0) || !(years > 0)) return 0
  if (capital >= expenses * years) return 0
  const lasts = (rate) => (expenses * (1 - (1 + rate) ** -years)) / rate
  let low = 1e-9
  let high = 1
  if (lasts(high) > capital) return null
  for (let k = 0; k < 80; k += 1) {
    const mid = (low + high) / 2
    if (lasts(mid) > capital) low = mid
    else high = mid
  }
  return (low + high) / 2
}

/**
 * Niveau de vie de chaque enfant : [{ key, index, capital, years (jusqu'à ses 90 ans), cover (années de tes dépenses
 * sans rendement), required (rendement réel nécessaire), perpetual (dépenses / capital : vivre des revenus),
 * success (part des trajectoires où le capital tient) }]. `expenses` : tes dépenses par an ; `inflation` : par an
 * (0.02) ; `birthYears` : année de naissance de chaque enfant ; `runs` : trajectoires simulées.
 */
export function lifestyle(result, { expenses, inflation = 0.02, birthYears = [], thisYear, runs = 500, portfolio = HEIR_PORTFOLIO }) {
  if (!result?.heirs || !(expenses > 0)) return []
  return result.heirs
    .filter((heir) => heir.kind === 'child')
    .map((heir) => {
      const born = birthYears[heir.index]
      const years = typeof born === 'number' ? Math.max(10, LIFE_AGE - (thisYear - born)) : DEFAULT_YEARS
      const capital = Math.max(0, heir.net)
      let success = null
      if (capital > 0) {
        const simulation = simulateWithdrawals(
          { assets: [{ name: 'heir', amount: capital, mu: portfolio.mu, sigma: portfolio.sigma, rho: 0, invest: true }], years: 0, inflation, runs, seed: 7 },
          { rate: expenses / capital, years, strategies: ['fixed'] },
        )
        success = simulation.strategies.fixed.success
      }
      return {
        key: heir.key,
        index: heir.index,
        capital,
        years,
        cover: capital / expenses,
        required: requiredReturn(capital, expenses, years),
        perpetual: capital > 0 ? expenses / capital : null,
        success,
      }
    })
}
