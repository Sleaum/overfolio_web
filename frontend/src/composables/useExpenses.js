// Tes dépenses par an, les mêmes pour FIRE et Estate, saisies dans « Ton plan » : ta valeur (lib/fireSettings.js), sinon
// l'ancienne valeur saisie dans Estate (estate.lifestyle, en euros), sinon 12 fois les dépenses du mois de l'onglet budget.
//
//   const { expenses, fromBudget, month } = useExpenses()
//   expenses   { value (devise d'affichage) | null, source: 'mine' | 'budget' | 'none' }

import { computed } from 'vue'
import { budgetSavings } from '../lib/budgetSavings.js'
import { convertLatest, displayCurrency } from '../lib/displayCurrency.js'
import { estateSettings } from '../lib/estateSettings.js'
import { fireSettings } from '../lib/fireSettings.js'
import { usePlan } from './usePlan.js'

export function useExpenses() {
  const { budget } = usePlan()

  // Budget du mois : revenus, épargne, dépenses ; null sans onglet ou sans flux
  const month = computed(() => {
    try {
      return budget.data.value ? budgetSavings(budget.data.value) : null
    } catch {
      return null
    }
  })
  const fromBudget = computed(() => (month.value?.expenses > 0 ? month.value.expenses * 12 : null))
  const expenses = computed(() => {
    if (typeof fireSettings.value.expenses === 'number') return { value: fireSettings.value.expenses, source: 'mine' }
    const old = estateSettings.value.lifestyle
    const converted = typeof old === 'number' && old > 0 ? convertLatest(old, 'EUR', displayCurrency.value) : null
    if (converted !== null) return { value: Math.round(converted), source: 'mine' }
    if (fromBudget.value !== null) return { value: fromBudget.value, source: 'budget' }
    return { value: null, source: 'none' }
  })

  return { expenses, fromBudget, month }
}
