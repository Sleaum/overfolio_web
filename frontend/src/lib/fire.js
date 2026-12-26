// Briques de calcul du plan (lib/plan.js, lib/lifePlan.js) : rendement réel et temps pour atteindre un montant. Le nombre
// FIRE (dépenses / taux de retrait) est affiché dans Your plan ; la page Plan > FIRE n'est qu'une explication.
// Fonctions pures, testées dans tests/fire.test.js.

/** Valeurs par défaut des réglages vides : taux de retrait, inflation (% par an), âge de la retraite, rendement. */
export const FIRE_DEFAULTS = { withdrawalRate: 4, inflation: 2, pensionAge: 64, rate: 5 }

/** Au-delà, pas de date : « pas avant 100 ans ». */
export const MAX_YEARS = 100

/** Rendement réel en % par an, d'après le rendement et l'inflation (en % par an). */
export const realRate = (rate, inflation) => ((1 + rate / 100) / (1 + inflation / 100) - 1) * 100

const monthlyRate = (rate) => (1 + rate / 100) ** (1 / 12) - 1

/**
 * Mois pour aller de `start` à `target` (ou à `target(m)` si c'est une fonction du mois), en plaçant `monthly` chaque
 * mois au rendement `rate` (% par an, intérêts chaque mois). 0 si c'est déjà fait ; null si pas avant MAX_YEARS.
 */
export function monthsTo({ start, target, monthly = 0, rate = 0 }) {
  const goal = typeof target === 'function' ? target : () => target
  if (start >= goal(0)) return 0
  const r = monthlyRate(rate)
  let value = start
  for (let month = 1; month <= MAX_YEARS * 12; month += 1) {
    value = value * (1 + r) + monthly
    if (value >= goal(month)) return month
  }
  return null
}
