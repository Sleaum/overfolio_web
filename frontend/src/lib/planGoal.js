// L'objectif de ton plan sur « Patrimoine et tendance » (lib/charts/flowTrend.js) : { iso, amount } au début de la phase
// Consommation, en monnaie d'aujourd'hui, ou null. Le graphique ne lit que history : la page Flow le calcule (planGoalOf).

import { shallowRef } from 'vue'

export const planGoal = shallowRef(null)

/** Objectif d'un plan (accountPlan) ; null sans date à toi (ni année de naissance, ni début des retraits) ou déjà passé. */
export const planGoalOf = (plan) => (plan?.origin.date === 'mine' && plan.months > 0 && plan.amount > 0 ? { iso: plan.date, amount: plan.amount } : null)
