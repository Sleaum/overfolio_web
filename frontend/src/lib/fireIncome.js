// Models > FIRE, « Ce que tes revenus couvrent déjà » (components/fire/FireIncome.vue) : les revenus de tes placements
// (onglet facultatif income, lib/income.js : dividendes, loyers, intérêts…) des 12 derniers mois entiers, rapportés à
// tes dépenses annuelles, et la même chose un an plus tôt. Fonction pure, testée dans tests/fireIncome.test.js.

import { INCOME_KINDS } from './income.js'

/** Mois « AAAA-MM » décalé de `delta` mois. */
function shiftMonth(key, delta) {
  const [year, month] = key.split('-').map(Number)
  const index = year * 12 + month - 1 + delta
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/**
 * `entries` : readIncome ; `today` : AAAA-MM-JJ (le mois en cours n'est pas compté, il n'est pas fini) ; `expenses` :
 * dépenses annuelles. Renvoie { from, to (mois « AAAA-MM »), total, kinds: [{ kind, amount, share }], coverage,
 * previous, previousCoverage, months: [{ key, total }] (12 mois), monthlyExpenses } ; `previous` : null sans revenu
 * avant la période. null sans revenu sur la période.
 */
export function incomeCoverage(entries, today, expenses) {
  const current = today.slice(0, 7)
  const from = shiftMonth(current, -12)
  const to = shiftMonth(current, -1)
  const inWindow = (entry, start, end) => entry.iso.slice(0, 7) >= start && entry.iso.slice(0, 7) <= end
  const recent = entries.filter((entry) => inWindow(entry, from, to))
  if (!recent.length) return null
  const sum = (list) => list.reduce((total, entry) => total + entry.amount, 0)
  const total = sum(recent)
  const hasBefore = entries.some((entry) => entry.iso.slice(0, 7) < from)
  const previous = hasBefore ? sum(entries.filter((entry) => inWindow(entry, shiftMonth(from, -12), shiftMonth(to, -12)))) : null
  const coverage = (amount) => (expenses > 0 ? amount / expenses : null)
  return {
    from,
    to,
    total,
    kinds: INCOME_KINDS.map((kind) => {
      const amount = sum(recent.filter((entry) => entry.kind === kind))
      return { kind, amount, share: total ? amount / total : 0 }
    }).filter((item) => item.amount !== 0),
    coverage: coverage(total),
    previous,
    previousCoverage: previous === null ? null : coverage(previous),
    months: Array.from({ length: 12 }, (_, i) => {
      const key = shiftMonth(from, i)
      return { key, total: sum(recent.filter((entry) => entry.iso.startsWith(key))) }
    }),
    monthlyExpenses: expenses / 12,
  }
}
