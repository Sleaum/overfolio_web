// Models > FIRE, « Dans quel ordre retirer » (components/fire/FireOrder.vue) : tes enveloppes de placement rangées
// dans l'ordre où puiser le jour venu, d'abord là où les gains sont le moins imposés, d'après les règles françaises
// que le site connaît (lib/envelopeAccounts.js : PEA 5 ans, assurance vie 8 ans) et la date d'ouverture de chaque
// enveloppe (onglet facultatif envelopes), regardées à ta date FIRE. Une information, pas un conseil fiscal.
// Fonctions pures, testées dans tests/fireOrder.test.js.

import { findColumn, rowsOf, toLabel, toNumber } from './aggregate.js'
import { amountTable } from './amounts.js'
import { ruleOf } from './envelopeAccounts.js'

/**
 * Étapes, dans l'ordre : assurance vie passée 8 ans (jusqu'à l'abattement), PEA passé 5 ans, enveloppes imposées
 * (compte-titres), le matelas (livrets), puis ce qui attend : date d'ouverture inconnue, date clé pas encore passée,
 * enveloppes bloquées (PER, PEE), types inconnus.
 */
export const ORDER_STEPS = ['allowance', 'pea', 'taxed', 'cushion', 'unknownAge', 'wait', 'locked', 'other']

const plain = (text) =>
  String(text ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

/** Montant net de chaque enveloppe de `portfolio` (déjà sans le patrimoine d'usage) : [{ name, amount }] positifs. */
export function envelopeTotals(portfolio) {
  const columns = portfolio?.columns ?? []
  const envelope = findColumn(columns, ['Envelope'])
  const value = findColumn(columns, ['Assets Master Currency'])
  if (!envelope || !value) return []
  const totals = new Map()
  for (const row of rowsOf(amountTable(portfolio, 'net'))) {
    const name = toLabel(row[envelope], '')
    if (!name) continue
    const key = plain(name)
    const entry = totals.get(key) ?? { name, amount: 0 }
    entry.amount += toNumber(row[value]) || 0
    totals.set(key, entry)
  }
  return [...totals.values()].filter((entry) => entry.amount > 0).sort((a, b) => b.amount - a.amount)
}

/** Étape d'une enveloppe d'après son type et sa date clé (vraie, fausse, ou null si inconnue). */
function stepOf(kind, keyReached) {
  if (kind === 'lifeInsurance' || kind === 'pea' || kind === 'peaPme') {
    if (keyReached === null || keyReached === undefined) return 'unknownAge'
    if (!keyReached) return 'wait'
    return kind === 'lifeInsurance' ? 'allowance' : 'pea'
  }
  if (kind === 'cto') return 'taxed'
  if (kind === 'livretA' || kind === 'ldds' || kind === 'lep') return 'cushion'
  if (kind === 'per' || kind === 'pee') return 'locked'
  return 'other'
}

/**
 * `totals` : envelopeTotals ; `accounts` : envelopeAccounts(onglet envelopes, date FIRE) (dates d'ouverture et date clé
 * regardées à ta date FIRE ; [] sans l'onglet). Renvoie [{ step, envelopes: [{ name, amount, kind, opened, keyDate,
 * keyReached }] }] dans l'ordre d'ORDER_STEPS, sans les étapes vides ; dans une étape, du plus gros au plus petit.
 */
export function withdrawalOrder(totals, accounts = []) {
  const byName = new Map(accounts.map((account) => [plain(account.name), account]))
  const steps = new Map(ORDER_STEPS.map((step) => [step, []]))
  for (const { name, amount } of totals) {
    const account = byName.get(plain(name)) ?? null
    const kind = account?.kind ?? ruleOf(name)?.kind ?? null
    const keyReached = account ? account.keyReached : null
    steps.get(stepOf(kind, keyReached)).push({ name, amount, kind, opened: account?.opened ?? null, keyDate: account?.keyDate ?? null, keyReached })
  }
  return ORDER_STEPS.filter((step) => steps.get(step).length).map((step) => ({ step, envelopes: steps.get(step) }))
}
