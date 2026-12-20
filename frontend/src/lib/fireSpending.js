// Models > FIRE, « Ce que coûte une dépense » (components/fire/FireSpending.vue) : de combien une dépense repousse ta
// date d'indépendance. Une fois : ton capital d'aujourd'hui baisse d'autant. Chaque mois : tes dépenses montent (ton
// nombre FIRE aussi) et ton épargne baisse d'autant. Durées en mois avec leur fraction, pour qu'un petit achat compte
// en jours. Fonctions pures, testées dans tests/fireSpending.test.js.

import { MAX_YEARS, fireNumber, realRate } from './fire.js'

/** Mois (avec leur fraction) pour aller de `start` à `target` en plaçant `monthly` chaque mois au rendement `rate` (% par an) ; null si jamais. */
export function timeTo({ start, target, monthly = 0, rate = 0 }) {
  if (start >= target) return 0
  const r = (1 + rate / 100) ** (1 / 12) - 1
  let value = start
  for (let month = 1; month <= MAX_YEARS * 12; month += 1) {
    const previous = value
    value = value * (1 + r) + monthly
    if (value >= target) return month - 1 + (target - previous) / (value - previous)
  }
  return null
}

/** Jours moyens d'un mois. */
export const DAYS_PER_MONTH = 365.25 / 12

/**
 * `o` : { financial, expenses, monthly, rate, inflation, withdrawalRate } (comme firePlan) ; `amount` : la dépense ;
 * `recurring` : chaque mois (vrai) ou une fois. Renvoie { before, after (mois), delay (mois, null si l'une manque),
 * days (délai en jours), number (nombre FIRE après la dépense) }, ou null sans montant positif.
 */
export function spendingCost(o, amount, recurring = false) {
  if (!(amount > 0)) return null
  const real = realRate(o.rate, o.inflation)
  const number = fireNumber(o.expenses, o.withdrawalRate)
  const before = timeTo({ start: o.financial, target: number, monthly: o.monthly, rate: real })
  const afterNumber = recurring ? fireNumber(o.expenses + amount * 12, o.withdrawalRate) : number
  const after = recurring
    ? timeTo({ start: o.financial, target: afterNumber, monthly: o.monthly - amount, rate: real })
    : timeTo({ start: o.financial - amount, target: number, monthly: o.monthly, rate: real })
  const delay = before === null || after === null ? null : after - before
  return { before, after, delay, days: delay === null ? null : delay * DAYS_PER_MONTH, number: afterNumber }
}
