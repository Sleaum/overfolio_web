// Tes dépenses par an, les mêmes pour tout Plan, saisies dans Your plan (lib/expenses.js).
//
//   const { expenses, fromBudget, month } = useExpenses()
//   expenses   { value (devise d'affichage) | null, source: 'mine' | 'budget' | 'none' }

import { computed } from 'vue'
import { budgetMonth, yearFromBudget, yearlyExpenses } from '../lib/expenses.js'
import { usePlan } from './usePlan.js'

export function useExpenses() {
  const { budget } = usePlan()
  const month = computed(() => budgetMonth(budget.data.value))
  const fromBudget = computed(() => yearFromBudget(month.value))
  const expenses = computed(() => yearlyExpenses(month.value))
  return { expenses, fromBudget, month }
}
