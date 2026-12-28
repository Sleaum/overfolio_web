// Tes dépenses par an : ta valeur (lib/fireSettings.js), sinon l'ancienne valeur saisie dans Estate (estate.lifestyle, en
// euros), sinon 12 fois les dépenses du mois de l'onglet budget. Lues par le plan (lib/accountPlan.js) et useExpenses.js.

import { budgetSavings } from './budgetSavings.js'
import { convertLatest, displayCurrency } from './displayCurrency.js'
import { estateSettings } from './estateSettings.js'
import { fireSettings } from './fireSettings.js'

/** Budget du mois (revenus, épargne, dépenses) ; null sans onglet ou sans flux. */
export function budgetMonth(table) {
  try {
    return table ? budgetSavings(table) : null
  } catch {
    return null
  }
}

export const yearFromBudget = (month) => (month?.expenses > 0 ? month.expenses * 12 : null)

/** { value (devise d'affichage) | null, source: 'mine' | 'budget' | 'none' } ; `month` : budgetMonth(). */
export function yearlyExpenses(month) {
  if (typeof fireSettings.value.expenses === 'number') return { value: fireSettings.value.expenses, source: 'mine' }
  const old = estateSettings.value.lifestyle
  const converted = typeof old === 'number' && old > 0 ? convertLatest(old, 'EUR', displayCurrency.value) : null
  if (converted !== null) return { value: Math.round(converted), source: 'mine' }
  const fromBudget = yearFromBudget(month)
  return fromBudget !== null ? { value: fromBudget, source: 'budget' } : { value: null, source: 'none' }
}
