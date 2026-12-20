// Models > FIRE (indépendance financière, « Financial Independence, Retire Early ») : ton nombre FIRE, ta progression,
// ta date d'indépendance, l'effet de tes leviers, et les paliers Coast FIRE et Barista FIRE.
//
// - Nombre FIRE : tes dépenses annuelles / ton taux de retrait (4 % : la « règle des 4 % », soit 25 fois tes dépenses).
//   Paliers Lean (dépenses réduites à l'essentiel, × 0,75) et Fat (train de vie confortable, × 1,5).
// - Seul le patrimoine financier compte (lib/usageWealth.js) : ta résidence ne te verse rien.
// - Tout est en monnaie d'aujourd'hui : la projection prend le rendement réel, (1 + rendement) / (1 + inflation) − 1,
//   avec ton épargne mensuelle placée chaque mois.
// - Coast FIRE : le capital à partir duquel tu peux arrêter d'épargner : placé, il atteint seul ton nombre FIRE à l'âge
//   de la retraite. Barista FIRE : le capital qui suffit quand un temps partiel paie une partie
//   des dépenses.
// Fonctions pures, testées dans tests/fire.test.js.

/** Valeurs par défaut des réglages vides : taux de retrait, inflation (% par an), âge de la retraite, rendement. */
export const FIRE_DEFAULTS = { withdrawalRate: 4, inflation: 2, pensionAge: 64, rate: 5 }

/** Paliers : Lean (l'essentiel), FIRE, Fat (confortable), en part de tes dépenses. */
export const FIRE_LEVELS = [
  { key: 'lean', factor: 0.75 },
  { key: 'fire', factor: 1 },
  { key: 'fat', factor: 1.5 },
]

/** Leviers montrés : épargne en plus chaque mois, dépenses en moins (en part). */
export const LEVERS = { extraMonthly: 200, lessExpenses: 0.1 }

/** Au-delà, pas de date : « pas avant 100 ans ». */
export const MAX_YEARS = 100

/** Rendement réel en % par an, d'après le rendement et l'inflation (en % par an). */
export const realRate = (rate, inflation) => ((1 + rate / 100) / (1 + inflation / 100) - 1) * 100

/** Nombre FIRE : dépenses annuelles / taux de retrait (en %). */
export const fireNumber = (expenses, withdrawalRate) => (withdrawalRate > 0 ? expenses / (withdrawalRate / 100) : Infinity)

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

/** Patrimoine à la fin de chaque année, de `fromYear` (aujourd'hui) à `fromYear + years` : [{ year, value }]. */
export function firePath({ start, monthly = 0, rate = 0, fromYear, years }) {
  const r = monthlyRate(rate)
  const path = [{ year: fromYear, value: start }]
  let value = start
  for (let year = 1; year <= years; year += 1) {
    for (let month = 0; month < 12; month += 1) value = value * (1 + r) + monthly
    path.push({ year: fromYear + year, value })
  }
  return path
}

/** Date (AAAA-MM) dans `months` mois à partir de `today` (AAAA-MM-JJ) ; null sans mois. */
export function monthAfter(today, months) {
  if (months === null) return null
  const [year, month] = today.split('-').map(Number)
  const index = year * 12 + (month - 1) + months
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/**
 * Tout le calcul de la page :
 * @param {object} o
 * @param {number} o.financial patrimoine financier net d'aujourd'hui
 * @param {number} o.expenses dépenses annuelles (monnaie d'aujourd'hui)
 * @param {number} o.monthly épargne placée chaque mois
 * @param {number} o.rate rendement moyen en % par an
 * @param {number} o.inflation inflation en % par an
 * @param {number} o.withdrawalRate taux de retrait en %
 * @param {number|null} o.birthYear année de naissance (Coast FIRE, âges)
 * @param {number} o.pensionAge âge de la retraite
 * @param {number|null} o.partTime revenu mensuel d'un temps partiel (Barista FIRE)
 * @param {string} o.today AAAA-MM-JJ
 * Renvoie { real, number, levels: [{ key, target, progress, months, date, age }], main (palier FIRE),
 *   levers: { more: { months, gain }, less: { months, gain, number } }, coast | null, barista | null, age }.
 * `gain` : mois gagnés par rapport à aujourd'hui (null si l'une des deux dates manque).
 */
export function firePlan(o) {
  const real = realRate(o.rate, o.inflation)
  const number = fireNumber(o.expenses, o.withdrawalRate)
  const thisYear = Number(o.today.slice(0, 4))
  const age = o.birthYear ? thisYear - o.birthYear : null
  const ageAfter = (months) => (age === null || months === null ? null : age + months / 12)
  const reach = (target, monthly = o.monthly) => monthsTo({ start: o.financial, target, monthly, rate: real })
  const step = (key, target) => {
    const months = reach(target)
    return { key, target, progress: target > 0 ? o.financial / target : 1, months, date: monthAfter(o.today, months), age: ageAfter(months) }
  }

  const levels = FIRE_LEVELS.map((level) => step(level.key, number * level.factor))
  const main = levels.find((level) => level.key === 'fire')
  const gain = (months) => (main.months === null || months === null ? null : main.months - months)

  // Leviers : 200 € de plus chaque mois ; 10 % de dépenses en moins, qui baissent le nombre FIRE et s'épargnent
  const moreMonths = reach(number, o.monthly + LEVERS.extraMonthly)
  const saved = (o.expenses * LEVERS.lessExpenses) / 12
  const lessNumber = number * (1 - LEVERS.lessExpenses)
  const lessMonths = reach(lessNumber, o.monthly + saved)
  const levers = {
    more: { extra: LEVERS.extraMonthly, months: moreMonths, gain: gain(moreMonths) },
    less: { share: LEVERS.lessExpenses, saved, number: lessNumber, months: lessMonths, gain: gain(lessMonths) },
  }

  // Coast FIRE : capital qui atteint seul le nombre FIRE à l'âge de la retraite ; il baisse chaque mois qui passe
  let coast = null
  if (age !== null && o.pensionAge > age) {
    const left = (o.pensionAge - age) * 12
    const coastAt = (month) => number / (1 + real / 100) ** (Math.max(0, left - month) / 12)
    // Atteint après l'âge de la retraite : ce n'est plus du Coast FIRE (null : « pas avant la retraite »)
    const found = reach(coastAt)
    const months = found !== null && found <= left ? found : null
    coast = { target: coastAt(0), progress: o.financial / coastAt(0), months, date: monthAfter(o.today, months), age: ageAfter(months), pensionAge: o.pensionAge }
  }

  // Barista FIRE : le temps partiel paie une partie des dépenses ; le capital couvre le reste
  let barista = null
  if (o.partTime > 0) {
    const rest = Math.max(0, o.expenses - o.partTime * 12)
    barista = { partTime: o.partTime, ...step('barista', fireNumber(rest, o.withdrawalRate)) }
  }

  return { real, number, levels, main, levers, coast, barista, age }
}

/**
 * Courbe « taux d'épargne / années jusqu'à l'indépendance » : pour chaque taux de `rates` (parts de 0 à 1), avec tes
 * revenus mensuels `income`, dépenses = (1 − taux) × revenus, épargne = taux × revenus, depuis ton patrimoine
 * financier. [{ rate, years }] ; `years` null si pas avant MAX_YEARS.
 */
export function savingsRateCurve({ income, financial, rates, rate, inflation, withdrawalRate }) {
  const real = realRate(rate, inflation)
  return rates.map((share) => {
    const target = fireNumber((1 - share) * income * 12, withdrawalRate)
    const months = monthsTo({ start: financial, target, monthly: share * income, rate: real })
    return { rate: share, years: months === null ? null : months / 12 }
  })
}

/** Valeur d'aujourd'hui de `years` années de `amount` par an au rendement réel `rate` (% par an). */
export function annuity(amount, years, rate) {
  if (years <= 0) return 0
  const r = rate / 100
  return Math.abs(r) < 1e-9 ? amount * years : (amount * (1 - (1 + r) ** -years)) / r
}

/**
 * Le pont jusqu'à la retraite : avant l'âge de la retraite, ton capital paie toutes tes dépenses ; après, il ne
 * complète que ce que ta pension (mensuelle, en valeur d'aujourd'hui) ne couvre pas, au taux de retrait.
 * Capital nécessaire à une date : les dépenses des années de pont (valeur actuelle au rendement réel), plus le capital
 * de l'après-retraite ramené à cette date. Mêmes entrées que firePlan, plus `pension`.
 * Renvoie null sans âge ou sans pension ; sinon { pension, share (part des dépenses que couvre la pension), rest
 * (dépenses annuelles à financer après la retraite), after (capital de l'après-retraite), needNow, months, date, age,
 * bridgeYears, bridgeCost (à la date d'arrêt), gain (mois gagnés sur le nombre FIRE seul, null sans les deux dates) }.
 */
export function bridgePlan(o) {
  if (!o.birthYear || !(o.pension > 0)) return null
  const real = realRate(o.rate, o.inflation)
  const age = Number(o.today.slice(0, 4)) - o.birthYear
  const rest = Math.max(0, o.expenses - o.pension * 12)
  const after = fireNumber(rest, o.withdrawalRate)
  const yearsLeft = (month) => Math.max(0, o.pensionAge - (age + month / 12))
  const needAt = (month) => {
    const left = yearsLeft(month)
    return annuity(o.expenses, left, real) + after / (1 + real / 100) ** left
  }
  const months = monthsTo({ start: o.financial, target: needAt, monthly: o.monthly, rate: real })
  const classic = monthsTo({ start: o.financial, target: fireNumber(o.expenses, o.withdrawalRate), monthly: o.monthly, rate: real })
  const bridgeYears = months === null ? null : yearsLeft(months)
  return {
    pension: o.pension,
    share: o.expenses > 0 ? Math.min(1, (o.pension * 12) / o.expenses) : 1,
    rest,
    after,
    needNow: needAt(0),
    months,
    date: monthAfter(o.today, months),
    age: months === null ? null : age + months / 12,
    bridgeYears,
    bridgeCost: bridgeYears === null ? null : annuity(o.expenses, bridgeYears, real),
    gain: months === null || classic === null ? null : classic - months,
  }
}
