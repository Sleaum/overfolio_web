// Briques de calcul du plan (lib/plan.js, lib/lifePlan.js) : rendement réel. Le nombre
// FIRE (dépenses / taux de retrait) est affiché dans Your plan ; la page Plan > FIRE n'est qu'une explication.
// Fonctions pures, testées dans tests/fire.test.js.

/** Valeurs par défaut des réglages vides : taux de retrait, inflation (% par an), âge de la retraite, rendement. */
export const FIRE_DEFAULTS = { withdrawalRate: 4, inflation: 2, pensionAge: 64, rate: 5 }

/** Rendement réel en % par an, d'après le rendement et l'inflation (en % par an). */
export const realRate = (rate, inflation) => ((1 + rate / 100) / (1 + inflation / 100) - 1) * 100
