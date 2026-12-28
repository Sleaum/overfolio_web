// Ton plan, lu dans tes tables et ton profil : le même pour Plan (composables/usePlan.js), Annual review et Flow.
// Fonctions sans état : elles lisent les réglages du compte (réactifs) au moment de l'appel.

import { displayCurrency } from './displayCurrency.js'
import { budgetMonth, yearlyExpenses } from './expenses.js'
import { fireSettings } from './fireSettings.js'
import { profileGoal } from './goal.js'
import { market } from './market.js'
import { modelTarget } from './modelTarget.js'
import { resolvePlan } from './plan.js'
import { legacyPlan } from './planLegacy.js'
import { readPlanSheet } from './planSheet.js'
import { usageSubtypes } from './usageWealth.js'

/** Ce que tes tables apportent au plan (null si absentes) ; `today` : AAAA-MM-JJ. */
export const accountSheet = ({ portfolio = null, inout = null }, today) =>
  readPlanSheet({ portfolio, inout, usage: usageSubtypes.value, market: market.value, target: modelTarget.value, today })

/** Le plan en vigueur (resolvePlan) ; `sheet` : accountSheet() ; `budget` : la table, facultative ; `changes` : valeurs imposées. */
export const accountPlan = (sheet, { budget = null, today, changes = {} }) =>
  resolvePlan({
    goal: { ...profileGoal.value, ...changes },
    legacy: legacyPlan(),
    currency: displayCurrency.value,
    sheet,
    from: sheet.from,
    thisYear: Number(today.slice(0, 4)),
    life: { target: modelTarget.value, fire: fireSettings.value, need: yearlyExpenses(budgetMonth(budget)).value ?? 0 },
  })
