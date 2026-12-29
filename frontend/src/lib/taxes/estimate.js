// Page Taxes : l'impôt estimé d'une année, d'après ce que tu as saisi (lib/taxSettings.js), les ventes repérées
// (lib/taxes/sales.js) et l'onglet facultatif income. Tout est en euros. Fonctions pures, testées dans
// tests/taxEstimate.test.js.
//
// Total = impôt sur tes revenus (barème) + impôt sur tes placements (flat tax par défaut, au plus bas et au plus haut).
// - Titres : gains et pertes de l'année s'additionnent ; une perte ne réduit ni les dividendes ni les cryptos.
// - Cryptos : à part ; rien si les ventes de l'année ne dépassent pas 305 €.
// - Dividendes et intérêts : lignes de income hors PEA, assurance vie, PER, PEE et livrets réglementés.
// - Barème au lieu de la flat tax : deux choix séparés (titres et revenus : case 2OP ; cryptos : case 3CN), comparés au
//   plus bas et au plus haut. Dividendes comptés pour 60 %.

import { findColumn, rowsOf, toLabel, toNumber } from '../aggregate.js'
import { addYears } from '../envelopeAccounts.js'
import { incomeKind } from '../income.js'
import { CRYPTO_EXEMPT_SALES, DIVIDEND_ALLOWANCE, FLAT_RATE, LIFE_INSURANCE, baseParts, incomeTax, taxableIncome } from './rules.js'
import { assetRegime, envelopeKinds, isSheltered } from './sales.js'

const range = (low = 0, high = low) => ({ low, high })
const add = (a, b) => range(a.low + b.low, a.high + b.high)

/** Dividendes et intérêts imposables d'une année : { dividends, interest, sheltered (montant laissé de côté) }. */
export function placementIncome(table, year, envelopes = null) {
  const found = { dividends: 0, interest: 0, sheltered: 0 }
  const [date, amount, type, instrument, envelope] = ['Date', 'Amount', 'Type', 'Instrument', 'Envelope'].map((name) => findColumn(table?.columns ?? [], [name]))
  if (!date || !amount) return found
  const kindOf = envelopeKinds(envelopes)
  for (const row of rowsOf(table)) {
    if (!String(row[date] ?? '').startsWith(`${year}-`)) continue
    const kind = incomeKind(type ? row[type] : '')
    if (kind !== 'dividends' && kind !== 'interest') continue
    const place = envelope ? toLabel(row[envelope], '') : ''
    const source = instrument ? toLabel(row[instrument], '') : ''
    if (isSheltered(kindOf(place) || kindOf(source))) found.sheltered += toNumber(row[amount])
    else found[kind] += toNumber(row[amount])
  }
  return found
}

/** Ventes d'une année additionnées, sans celles écartées ni celles au prix d'achat inconnu. */
export function sumSales(sales, year, ignored = []) {
  const own = sales.filter((sale) => sale.month.startsWith(`${year}-`))
  const kept = own.filter((sale) => !ignored.includes(sale.id))
  const known = kept.filter((sale) => sale.gain)
  const total = (regime, pick) => known.filter((sale) => sale.regime === regime).reduce((sum, sale) => add(sum, pick(sale)), range())
  const cryptoSales = kept.filter((sale) => sale.regime === 'crypto').reduce((sum, sale) => add(sum, sale.proceeds), range())
  return {
    sales: own,
    securities: total('securities', (sale) => sale.gain),
    crypto: total('crypto', (sale) => sale.gain),
    cryptoSales,
    unknown: kept.length - known.length,
  }
}

/** Impôt des placements d'un cas (le plus bas ou le plus haut) : { flat, scale (null sans revenu saisi), choice }. */
function placementTax({ securities, crypto, dividends, interest }, income, household, rules) {
  const social = (securities + crypto) * rules.gainsSocial + (dividends + interest) * rules.incomeSocial
  const flat = (securities + crypto + dividends + interest) * FLAT_RATE + social
  if (income === null) return { flat, scale: null, choice: null }
  const base = incomeTax(income, household, rules).tax
  const options = [
    { capital: false, crypto: false },
    { capital: true, crypto: false },
    { capital: false, crypto: true },
    { capital: true, crypto: true },
  ].map((choice) => {
    const added = (choice.capital ? securities + dividends * (1 - DIVIDEND_ALLOWANCE) + interest : 0) + (choice.crypto ? crypto : 0)
    const kept = (choice.capital ? 0 : securities + dividends + interest) + (choice.crypto ? 0 : crypto)
    return { choice, tax: incomeTax(income + added, household, rules).tax - base + kept * FLAT_RATE + social }
  })
  // À montant égal, la flat tax (la première) : rien à cocher
  const best = options.reduce((a, b) => (b.tax < a.tax - 0.5 ? b : a))
  return { flat, scale: best.tax, choice: best.choice }
}

/**
 * Impôt estimé d'une année de revenus :
 * { income: { taxable, tax, bracket, capped, decote } ou null, placements: { low, high } (flat tax), scale: { low, high,
 *   same (même choix aux deux bouts), choice } ou null, best: 'flat' | 'scale' | 'depends' | null, total, remaining
 *   ({ low, high } ou null si rien n'est saisi comme déjà payé), gains, parts }, ou null sans règles pour l'année.
 */
export function estimateYear({ rules, entry, sums, received }) {
  if (!rules) return null
  const couple = entry?.situation === 'couple'
  const household = { couple, parts: Math.max(baseParts(couple), entry?.parts ?? baseParts(couple)) }
  const taxable = taxableIncome(entry, rules)
  const own = taxable === null ? null : { taxable, ...incomeTax(taxable, household, rules) }

  const positive = ({ low, high }) => range(Math.max(0, low), Math.max(0, high))
  const securities = positive(sums.securities)
  const cryptoGain = positive(sums.crypto)
  const crypto = range(sums.cryptoSales.low > CRYPTO_EXEMPT_SALES ? cryptoGain.low : 0, sums.cryptoSales.high > CRYPTO_EXEMPT_SALES ? cryptoGain.high : 0)
  const caseOf = (end) =>
    placementTax({ securities: securities[end], crypto: crypto[end], dividends: Math.max(0, received.dividends), interest: Math.max(0, received.interest) }, taxable, household, rules)
  const [low, high] = [caseOf('low'), caseOf('high')]

  const placements = range(low.flat, high.flat)
  const saves = (item) => item.scale !== null && (item.choice.capital || item.choice.crypto)
  const same = JSON.stringify(low.choice) === JSON.stringify(high.choice)
  // Le bout où il n'y a rien à imposer ne départage pas
  const ends = [low, high].filter((item) => item.flat > 0.5)
  const best = taxable === null || !ends.length ? null : ends.every(saves) ? 'scale' : ends.some(saves) ? 'depends' : 'flat'
  const total = add(range(own?.tax ?? 0), placements)
  const paid = ['withheld', 'prepaid', 'bankSocial', 'credits'].map((key) => entry?.[key]).filter((amount) => typeof amount === 'number')
  const already = paid.reduce((sum, amount) => sum + amount, 0)
  return {
    income: own,
    household,
    gains: { securities, crypto },
    placements,
    scale: taxable === null ? null : { low: low.scale, high: high.scale, same, choice: high.choice },
    best,
    total,
    remaining: paid.length ? range(total.low - already, total.high - already) : null,
  }
}

/**
 * Impôt si tu vendais tout aujourd'hui, par enveloppe : [{ name, kind, value, gain, tax, rate, reason }], de la plus
 * grosse à la plus petite. `kind` : 'securities', 'crypto', ou le type d'enveloppe. `tax` null quand il n'est pas
 * calculé ; `reason` dit pourquoi ('invested', 'account', 'rules') ou ce qui s'applique ('exempt', 'after', 'before').
 * PEA et assurance vie : gain = valeur de l'enveloppe − versements (onglet envelopes) ; l'âge vient de sa date d'ouverture.
 * @param {{ portfolio: any, envelopes: any, rules: any, couple?: boolean, today: string, isUsage?: (row: any) => boolean }} options
 */
export function latentTax({ portfolio, envelopes, rules, couple = false, today, isUsage = () => false }) {
  const columns = portfolio?.columns ?? []
  const [asset, sub, instrument, envelope, value, invested] = ['Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Assets Master Currency', 'Invested'].map((name) => findColumn(columns, [name]))
  if (!value || !rules) return []
  const kindOf = envelopeKinds(envelopes)
  const groups = new Map()
  for (const row of rowsOf(portfolio)) {
    const amount = toNumber(row[value])
    if (!(amount > 0) || isUsage(row)) continue
    const place = envelope ? toLabel(row[envelope], '') : ''
    const kind = kindOf(place)
    const type = asset ? toLabel(row[asset], '') : ''
    const cash = /^(fiat|cash|liquidites|liquidités)$/i.test(type.trim())
    const regime = assetRegime(type, sub ? row[sub] : '', instrument ? row[instrument] : '')
    const sheltered = isSheltered(kind)
    if (!sheltered && (cash || regime === 'other')) continue
    const own = sheltered ? kind : regime
    const key = `${own}|${place.trim().toLowerCase()}`
    const group = groups.get(key) ?? { name: place, kind: own, value: 0, paid: 0, known: 0 }
    const cost = invested ? toNumber(row[invested]) : 0
    group.value += amount
    if (cost > 0) {
      group.paid += cost
      group.known += amount
    }
    groups.set(key, group)
  }

  const [nameCol, openedCol, contributionsCol] = ['Envelope', 'Opened', 'Contributions'].map((name) => findColumn(envelopes?.columns ?? [], [name]))
  const accountOf = (name) => {
    const row = nameCol ? rowsOf(envelopes).find((item) => String(item[nameCol] ?? '').trim().toLowerCase() === name.trim().toLowerCase()) : null
    return { opened: row && openedCol ? row[openedCol] : null, contributions: row && contributionsCol ? toNumber(row[contributionsCol]) : 0 }
  }
  const flat = FLAT_RATE + rules.gainsSocial
  const result = [...groups.values()].map((group) => {
    const base = { name: group.name, kind: group.kind, value: group.value, gain: null, tax: null, reason: '' }
    if (['livretA', 'ldds', 'lep'].includes(group.kind)) return { ...base, tax: 0, reason: 'exempt' }
    if (group.kind === 'per' || group.kind === 'pee') return { ...base, reason: 'rules' }
    if (group.kind === 'securities' || group.kind === 'crypto') {
      if (!group.known) return { ...base, reason: 'invested' }
      const gain = group.known - group.paid
      return { ...base, gain, tax: Math.max(0, gain) * flat, reason: group.known < group.value - 0.5 ? 'partial' : '' }
    }
    const { opened, contributions } = accountOf(group.name)
    if (!opened || !(contributions > 0)) return { ...base, reason: 'account' }
    const gain = group.value - contributions
    const taxedGain = Math.max(0, gain)
    const old = addYears(opened, group.kind === 'lifeInsurance' ? 8 : 5) <= today
    let tax = taxedGain * (old ? rules.gainsSocial : flat)
    if (group.kind === 'lifeInsurance') {
      const allowance = LIFE_INSURANCE.allowance[couple ? 'couple' : 'single']
      tax = taxedGain * LIFE_INSURANCE.social + (old ? Math.max(0, taxedGain - allowance) * LIFE_INSURANCE.reduced : taxedGain * FLAT_RATE)
    }
    return { ...base, gain, tax, reason: old ? 'after' : 'before' }
  })
  return result.sort((a, b) => b.value - a.value)
}
