// Valeurs du plan autrefois réglées sur une seule page (FIRE, Target), lues en secours tant que ton plan (lib/goal.js) ne
// les a pas ; et l'inflation du plan, pour les pages et graphiques hors de Simulation et de Models.

import { fireSettings } from './fireSettings.js'
import { profileGoal } from './goal.js'
import { modelTarget } from './modelTarget.js'
import { PLAN_DEFAULTS } from './plan.js'
import { DEFAULT_YEAR } from './target.js'

/** Anciens réglages d'une seule page (réactifs), pour qui ne les a pas encore dans son plan. */
export function legacyPlan() {
  const fire = fireSettings.value
  const target = modelTarget.value
  return {
    inflation: fire.inflation ?? target.usageInflation,
    withdrawalRate: fire.withdrawalRate,
    rate: target.rate,
    monthly: target.monthly,
    date: target.year !== DEFAULT_YEAR ? `${target.year}-12-31` : null,
  }
}

/** Inflation de ton plan, en % par an (réactive), pour les pages hors de Simulation et de Models. */
export const planInflation = () => profileGoal.value.inflation ?? legacyPlan().inflation ?? PLAN_DEFAULTS.inflation
