// Tes crédits, prêt par prêt : capital restant dû (table portfolio, colonne Liabilities Master Currency), et, si la
// ligne du prêt les donne, son taux (Rate), sa mensualité (Payment) et sa date de fin (End Date) ; colonnes
// facultatives (backend/googlesheet/schema.py). Le site en tire ce qu'il reste à payer en intérêts et la fin du prêt.
// Détail de « Tes crédits » sur Flow (components/CreditDetails.vue). Fonctions pures (tests/credits.test.js).

import { findColumn, rowsOf, toLabel, toNumber } from './aggregate.js'

/** Au-delà, un prêt n'est pas suivi mois par mois (60 ans) : sa mensualité ne couvre pas les intérêts. */
const MAX_MONTHS = 720

/**
 * Écart toléré entre la fin écrite dans la feuille et celle que donne la mensualité : 6 mois, ou 10 % de la durée qui
 * reste (une mensualité assurance comprise, un taux arrondi).
 */
const END_TOLERANCE = { months: 6, share: 0.1 }

/**
 * Taux annuel en % : 1,5 pour 1,5 %, 0,2 pour 0,2 %. Le serveur lit déjà une cellule au format pourcentage dans cette
 * unité (backend/googlesheet/services.py) ; une feuille synchronisée avant garde sa fraction (0,015), reconnue sous 0,1
 * en attendant la prochaine synchronisation. null pour une cellule vide ou un taux impossible.
 */
export function readRate(value) {
  const n = toNumber(value)
  if (value === null || value === undefined || value === '' || !Number.isFinite(n) || n < 0) return null
  const pct = n > 0 && n < 0.1 ? n * 100 : n
  return pct <= 30 ? pct : null
}

/** Mensualité constante qui rembourse `balance` en `months` mois au taux annuel `ratePct` (prêt amortissable). */
export function annuityPayment(balance, ratePct, months) {
  if (!(balance > 0) || !(months > 0)) return null
  const r = ratePct / 100 / 12
  return r === 0 ? balance / months : (balance * r) / (1 - (1 + r) ** -months)
}

/**
 * Remboursement mois par mois de `balance` au taux `ratePct` avec une mensualité `payment` : { months, interest }
 * (nombre de mensualités, intérêts payés d'ici là), ou null si la mensualité ne couvre pas les intérêts.
 */
export function amortize(balance, ratePct, payment) {
  const r = ratePct / 100 / 12
  if (!(balance > 0) || !(payment > balance * r)) return null
  let left = balance
  let interest = 0
  let months = 0
  while (left > 0.005 && months < MAX_MONTHS) {
    const due = left * r
    interest += due
    left -= Math.min(left, payment - due)
    months += 1
  }
  return months < MAX_MONTHS ? { months, interest } : null
}

/** Nombre de mois (arrondi au supérieur) de `fromIso` à `toIso`, "AAAA-MM-JJ" ; 0 si la date est passée. */
export function monthsUntil(fromIso, toIso) {
  const [y1, m1, d1] = fromIso.split('-').map(Number)
  const [y2, m2, d2] = toIso.split('-').map(Number)
  const months = (y2 - y1) * 12 + (m2 - m1) + (d2 > d1 ? 1 : 0)
  return Math.max(0, months)
}

/** "AAAA-MM-JJ" `months` mois après `iso` (le 1er du mois). */
export function addMonthsIso(iso, months) {
  const [y, m] = iso.split('-').map(Number)
  const index = y * 12 + (m - 1) + months
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`
}

/** La mensualité saisie (`plan` : amortize) contredit-elle la fin saisie, dans `endMonths` mois (null : pas de fin) ? */
function endConflict(plan, endMonths, todayIso) {
  if (!plan) return { end: null }
  if (endMonths === null) return null
  const limit = Math.max(END_TOLERANCE.months, endMonths * END_TOLERANCE.share)
  return Math.abs(plan.months - endMonths) > limit ? { end: addMonthsIso(todayIso, plan.months) } : null
}

/**
 * Prêts de `portfolio` (lignes dont le montant de dette est négatif), au `todayIso` :
 * [{ name, balance, rate, payment, paymentEstimated, end, endEstimated, monthsLeft, interestLeft, conflict }], du plus
 * gros au plus petit. Ce que la feuille ne donne pas vaut null ; avec le taux et la mensualité (ou le taux et la date de fin,
 * dont on tire la mensualité), le site calcule les intérêts qu'il reste à payer et, sans date de fin, quand le prêt
 * finira. `conflict` : la mensualité de la feuille contredit le reste, { end: fin que donne la mensualité, ou null si elle
 * ne rembourse jamais le prêt }, sinon null. `known` : au moins une colonne de détail (taux, mensualité ou date de fin) est dans la feuille.
 */
export function creditDetails(portfolio, todayIso) {
  if (!portfolio?.columns) return { loans: [], known: false }
  const debt = findColumn(portfolio.columns, ['Liabilities Master Currency'])
  if (!debt) return { loans: [], known: false }
  const name = findColumn(portfolio.columns, ['Instrument']) ?? findColumn(portfolio.columns, ['Asset'])
  const rateCol = findColumn(portfolio.columns, ['Rate'])
  const paymentCol = findColumn(portfolio.columns, ['Payment'])
  const endCol = findColumn(portfolio.columns, ['End Date'])

  const loans = []
  for (const row of rowsOf(portfolio)) {
    const balance = -toNumber(row[debt])
    if (!(balance > 0)) continue
    const rate = rateCol ? readRate(row[rateCol]) : null
    const given = paymentCol ? toNumber(row[paymentCol]) : NaN
    const end = endCol && typeof row[endCol] === 'string' && row[endCol] > todayIso ? row[endCol] : null
    let payment = given > 0 ? given : null
    let paymentEstimated = false
    if (payment === null && rate !== null && end) {
      payment = annuityPayment(balance, rate, monthsUntil(todayIso, end))
      paymentEstimated = payment !== null
    }
    const plan = rate !== null && payment !== null ? amortize(balance, rate, payment) : null
    const monthsLeft = end ? monthsUntil(todayIso, end) : plan?.months ?? null
    const conflict = rate !== null && given > 0 ? endConflict(plan, end ? monthsLeft : null, todayIso) : null
    loans.push({
      name: name ? toLabel(row[name]) : '',
      balance,
      rate,
      payment,
      paymentEstimated,
      end: end ?? (plan ? addMonthsIso(todayIso, plan.months) : null),
      endEstimated: !end && Boolean(plan),
      monthsLeft,
      interestLeft: plan ? plan.interest : null,
      conflict,
    })
  }
  return { loans: loans.sort((a, b) => b.balance - a.balance), known: Boolean(rateCol || paymentCol || endCol) }
}
