// Page Taxes : ventes repérées dans history et fourchette de leur gain. La feuille ne garde que la quantité de chaque
// ligne à chaque relevé : une quantité qui baisse est une vente, à un prix compris entre le plus bas et le plus haut de
// la période. Fonctions pures, testées dans tests/taxSales.test.js. Montants en euros.
//
// 1. readPositions : la quantité, la valeur et le montant investi de chaque ligne, relevé par relevé ;
// 2. findMoves : les périodes où une quantité change (`windows`, dont le serveur donne les cours extrêmes :
//    POST /api/price-ranges/) ;
// 3. findSales : pour chaque vente, le prix de vente et le prix moyen d'achat au plus bas et au plus haut, puis le gain :
//    max = quantité × (vente la plus haute − achat le plus bas), min = quantité × (vente la plus basse − achat le plus haut).
//
// Prix moyen d'achat d'une part : montant investi / quantité quand la feuille le donne (colonne Invested), au relevé ou
// à un relevé suivant sans achat entre les deux (une vente ne change pas le prix moyen) ; sinon la moyenne des achats
// vus, chacun entre le plus bas et le plus haut de sa période ; sinon inconnu : la vente est montrée sans gain.
//
// Pas vu : un achat et une vente entre deux relevés, une ligne sans quantité. Laissé de côté : liquidités, patrimoine
// d'usage, immobilier et métaux (autres règles), et ce qui se vend dans une enveloppe où seul le retrait compte
// (PEA, assurance vie, PER, PEE).

import { findColumn, toLabel, toNumber } from '../aggregate.js'
import { recordReader } from '../annualReview.js'
import { ruleOf } from '../envelopeAccounts.js'
import { lineKeyReader, matchLines } from '../lineKeys.js'
import { isCashAsset } from '../recordCompare.js'
import { readWealth } from '../returns.js'
import { splitRatio } from '../splits.js'
import { usageTest } from '../usageWealth.js'

const plain = (text) =>
  String(text ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

const TOLERANCE = 1e-6 // arrondis de parts
const MIN_AMOUNT = 1 // euro : une baisse plus petite est un arrondi ou des frais
const NEAR = 1.25 // cours lus : rejetés si le prix d'un relevé est hors de la fourchette de plus de 25 %
const LISTED = /\b(etf|etc|etp|etn|tracker)\b/

/** Enveloppes où une vente n'est pas imposée : seul un retrait compte (ou rien, pour un livret réglementé). */
const SHELTERED = new Set(['pea', 'peaPme', 'lifeInsurance', 'per', 'pee', 'livretA', 'ldds', 'lep'])
export const isSheltered = (kind) => SHELTERED.has(kind)

/** Type de chaque enveloppe : (nom) -> 'pea', 'lifeInsurance'…, ou '' ; d'après l'onglet envelopes, sinon le nom. */
export function envelopeKinds(envelopes) {
  const name = findColumn(envelopes?.columns ?? [], ['Envelope'])
  const type = findColumn(envelopes?.columns ?? [], ['Type'])
  const types = new Map((name ? (envelopes.rows ?? []) : []).map((row) => [plain(row[name]), type ? toLabel(row[type], '') : '']))
  return (envelope) => ruleOf(String(envelope ?? ''), types.get(plain(envelope)) ?? '')?.kind ?? ''
}

/** Régime d'une ligne : 'securities' (titres), 'crypto', ou 'other' (immobilier, métaux : autres règles). */
export function assetRegime(asset, sub, name) {
  const type = plain(asset)
  const words = `${plain(sub)} ${plain(name)}`
  if (LISTED.test(words)) return 'securities'
  if (type.startsWith('crypto') || type === 'bitcoin') return 'crypto'
  if (/real ?estate|immobilier|commodit|metal|matieres? premieres?|^gold$|^or$|collect|depreciat/.test(type)) return 'other'
  return 'securities'
}

/**
 * Lignes suivies d'un relevé à l'autre : { records: [{ iso, key }], lines: [{ key, name, envelope, kind, regime, cells }],
 * unmeasured }. `cells[i]` : { quantity, value, invested (null si inconnu) } au relevé i, ou null si la ligne n'y est pas.
 * `unmeasured` : noms des lignes imposables sans quantité au dernier relevé (leurs ventes ne se voient pas).
 */
export function readPositions(history, { portfolio = null, envelopes = null, usageNames = [] } = {}) {
  const wealth = readWealth(history)
  const records = wealth.points.map(({ iso, key }) => ({ iso, key }))
  const read = recordReader(history)
  const kindOf = envelopeKinds(envelopes)
  const column = (table, name) => findColumn(table?.columns ?? [], [name])
  const [asset, sub, instrument, envelope, quantity, value, invested] = ['Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Quantity', 'Assets Master Currency', 'Invested'].map((name) => column(history, name))
  const isUsage = sub ? usageTest(history, usageNames, history) : () => false
  const keyOf = lineKeyReader(history.columns)

  // Montant investi des positions actuelles : portfolio l'a souvent, history rarement
  const currentInvested = new Map()
  const cost = column(portfolio, 'Invested')
  if (cost && wealth.current) {
    const portfolioKey = lineKeyReader(portfolio.columns.filter((name) => history.columns.includes(name)))
    for (const row of portfolio.rows ?? []) {
      const amount = toNumber(row[cost])
      if (amount > 0) currentInvested.set(portfolioKey(row), (currentInvested.get(portfolioKey(row)) ?? 0) + amount)
    }
  }

  const lines = new Map() // clé d'origine -> ligne
  const unmeasured = new Set()
  records.forEach(({ iso }, index) => {
    const last = index === records.length - 1
    const found = new Map()
    for (const row of read(iso)) {
      const name = instrument ? toLabel(row[instrument], '') : ''
      const type = asset ? toLabel(row[asset], '') : ''
      const amount = toNumber(row[value])
      if (!name || isCashAsset(type) || !(amount > 0) || isUsage(row)) continue
      const regime = assetRegime(type, sub ? row[sub] : '', name)
      const place = envelope ? toLabel(row[envelope], '') : ''
      const kind = kindOf(place)
      const count = quantity ? toNumber(row[quantity]) : 0
      if (!(count > 0)) {
        if (last && regime !== 'other' && !isSheltered(kind)) unmeasured.add(name)
        continue
      }
      const key = keyOf(row)
      const cell = found.get(key) ?? { key, name, envelope: place, kind, regime, quantity: 0, value: 0, invested: 0 }
      cell.quantity += count
      cell.value += amount
      const paid = invested ? toNumber(row[invested]) : 0
      // Deux lignes identiques dont une sans montant investi : le total est inconnu
      cell.invested = cell.invested === null || !(paid > 0) ? null : cell.invested + paid
      found.set(key, cell)
    }
    const matches = matchLines([...found.keys()], [...lines.values()].map((line) => line.key))
    const byKey = new Map([...lines.values()].map((line) => [line.key, line]))
    for (const [key, cell] of found) {
      let line = byKey.get(matches.get(key))
      if (!line) {
        line = { id: key, key, cells: records.map(() => null) }
        lines.set(key, line)
      }
      Object.assign(line, { key, name: cell.name, envelope: cell.envelope, kind: cell.kind, regime: cell.regime })
      line.cells[index] = { quantity: cell.quantity, value: cell.value, invested: cell.invested ?? (last ? (currentInvested.get(key) ?? null) : null) }
    }
  })
  return { records, lines: [...lines.values()], unmeasured: [...unmeasured] }
}

const taxed = (line) => line.regime !== 'other' && !isSheltered(line.kind)

/** Parts gagnées ou perdues entre deux relevés, division de titres neutralisée : { split, delta }. */
function moveOf(before, after) {
  if (!before || !after) return { split: 1, delta: (after?.quantity ?? 0) - (before?.quantity ?? 0) }
  const split = splitRatio({ quantity: before.quantity, amount: before.value }, { quantity: after.quantity, amount: after.value })
  const delta = after.quantity - before.quantity * split
  return { split, delta: Math.abs(delta) <= TOLERANCE * after.quantity ? 0 : delta }
}

const windowId = (line, index) => `${index}|${line.id}`

/**
 * Périodes dont il faut les cours extrêmes : [{ id, key, from, to }]. Les achats et les ventes des lignes imposables qui
 * ont une vente, et toutes les cryptos des périodes où l'une est vendue (leur calcul porte sur l'ensemble).
 */
export function findWindows({ records, lines }) {
  const found = new Map()
  const add = (line, index) =>
    found.set(windowId(line, index), { id: windowId(line, index), key: line.key, from: records[index - 1].iso, to: records[index].iso })
  const cryptos = lines.filter((line) => line.regime === 'crypto')
  const sold = (line, index) => taxed(line) && Boolean(line.cells[index - 1]) && moveOf(line.cells[index - 1], line.cells[index]).delta < 0
  for (const line of lines) {
    const sales = records.map((_, index) => index).filter((index) => index > 0 && sold(line, index))
    if (!sales.length) continue
    const others = line.regime === 'crypto' ? cryptos : [line]
    for (const index of sales) for (const other of others) if (other.cells[index - 1]) add(other, index)
    for (const other of others) {
      for (let index = 1; index <= sales[sales.length - 1]; index += 1) {
        if (moveOf(other.cells[index - 1], other.cells[index]).delta > 0) add(other, index)
      }
    }
  }
  return [...found.values()]
}

/** Prix d'une part pendant la période qui finit au relevé `index` : { low, high, approx }, en parts d'après la période. */
function priceIn(line, index, ranges) {
  const [before, after] = [line.cells[index - 1], line.cells[index]]
  const { split } = moveOf(before, after)
  const known = [before && before.value / before.quantity / split, after && after.value / after.quantity].filter(Boolean)
  const range = ranges.get(windowId(line, index))
  // Un cours loin des prix de la feuille n'est pas celui de cette ligne (autre titre, once et pièce, division)
  const fits = range && range.low > 0 && known.every((price) => price >= range.low / NEAR && price <= range.high * NEAR)
  if (fits) return { low: range.low, high: range.high, approx: false }
  return { low: Math.min(...known), high: Math.max(...known), approx: true }
}

/** Prix moyen d'achat d'une part après chaque relevé : [{ low, high, exact } ou null]. */
function unitCosts(line, ranges) {
  const { cells } = line
  const exact = cells.map((cell) => (cell && cell.invested > 0 ? cell.invested / cell.quantity : null))
  for (let i = cells.length - 2; i >= 0; i -= 1) {
    if (exact[i] !== null || exact[i + 1] === null || !cells[i]) continue
    const { split, delta } = moveOf(cells[i], cells[i + 1])
    if (delta <= 0) exact[i] = exact[i + 1] * split
  }
  const costs = []
  cells.forEach((cell, index) => {
    if (!cell) return costs.push(null)
    if (exact[index] !== null) return costs.push({ low: exact[index], high: exact[index], exact: true })
    if (index === 0) return costs.push(null) // achetée avant le premier relevé : prix inconnu
    const before = cells[index - 1]
    const { split, delta } = moveOf(before, cell)
    const previous = costs[index - 1]
    if (before && !previous) return costs.push(null)
    if (delta <= 0) return costs.push({ low: previous.low / split, high: previous.high / split, exact: previous.exact })
    const price = priceIn(line, index, ranges)
    const kept = cell.quantity - delta
    const mean = (own, bought) => ((own ?? 0) * kept + bought * delta) / cell.quantity
    return costs.push({ low: mean(previous && previous.low / split, price.low), high: mean(previous && previous.high / split, price.high), exact: false })
  })
  return costs
}

/** Gain d'une vente de cryptos : prix de vente − coût total du portefeuille × prix de vente / valeur du portefeuille. */
function cryptoGain(line, index, quantity, price, cryptos, costsOf, ranges) {
  let [costLow, costHigh, restLow, restHigh] = [0, 0, 0, 0]
  for (const other of cryptos) {
    const before = other.cells[index - 1]
    if (!before) continue
    const cost = costsOf(other)[index - 1]
    if (!cost) return null
    costLow += cost.low * before.quantity
    costHigh += cost.high * before.quantity
    if (other === line) continue
    const range = priceIn(other, index, ranges)
    const { split } = moveOf(before, other.cells[index])
    restLow += range.low * before.quantity * split
    restHigh += range.high * before.quantity * split
  }
  const { split } = moveOf(line.cells[index - 1], line.cells[index])
  const held = line.cells[index - 1].quantity * split
  const gains = [price.low, price.high].flatMap((p) =>
    [restLow, restHigh].flatMap((rest) => [costLow, costHigh].map((cost) => quantity * p * (1 - cost / (held * p + rest)))),
  )
  return { low: Math.min(...gains), high: Math.max(...gains) }
}

/**
 * Ventes repérées : [{ id, line, name, envelope, regime, month, from, to, quantity, proceeds: { low, high }, gain:
 * { low, high } ou null, exactCost, flags }], de la plus récente à la plus ancienne. `ranges` : Map(id de période ->
 * { low, high }) du serveur. `flags` :
 * - 'transfer' : le même titre augmente autant sur une autre ligne (transfert d'un compte à l'autre ?) ;
 * - 'swap'     : une autre crypto augmente dans la même période (échange, pas imposable ?) ;
 * - 'approx'   : cours du mois indisponibles, prix des deux relevés seulement ;
 * - 'gap'      : la période commence l'année d'avant (relevé de décembre manquant) ;
 * - 'back'     : la ligne revient à un relevé suivant (oubliée dans un relevé ?).
 */
export function findSales(positions, ranges = new Map()) {
  const { records, lines } = positions
  const cryptos = lines.filter((line) => line.regime === 'crypto')
  const cache = new Map()
  const costsOf = (line) => {
    if (!cache.has(line)) cache.set(line, unitCosts(line, ranges))
    return cache.get(line)
  }
  const tickerOf = (line) => line.key.split('|')[3] ?? ''
  const same = (a, b) => a !== b && (plain(a.name) === plain(b.name) || (tickerOf(a) && tickerOf(a) === tickerOf(b)))
  const sales = []
  for (const line of lines.filter(taxed)) {
    for (let index = 1; index < records.length; index += 1) {
      const [before, after] = [line.cells[index - 1], line.cells[index]]
      if (!before) continue
      const { split, delta } = moveOf(before, after)
      const quantity = -delta
      const price = quantity > 0 ? priceIn(line, index, ranges) : null
      if (!price || quantity * price.high < MIN_AMOUNT) continue

      const cost = costsOf(line)[index - 1]
      let gain = null
      if (line.regime === 'crypto') gain = cryptoGain(line, index, quantity, price, cryptos, costsOf, ranges)
      else if (cost) gain = { low: quantity * (price.low - cost.high / split), high: quantity * (price.high - cost.low / split) }

      const grown = (other) => moveOf(other.cells[index - 1], other.cells[index]).delta
      const flags = []
      if (lines.some((other) => same(line, other) && grown(other) >= quantity * 0.9)) flags.push('transfer')
      if (line.regime === 'crypto' && cryptos.some((other) => other !== line && !same(line, other) && grown(other) > 0)) flags.push('swap')
      if (price.approx) flags.push('approx')
      const [from, to] = [records[index - 1], records[index]]
      if (from.key < `${Number(to.key.slice(0, 4)) - 1}-12`) flags.push('gap')
      if (!after && line.cells.slice(index + 1).some(Boolean)) flags.push('back')
      sales.push({
        id: `${to.key}|${line.id}`,
        name: line.name,
        envelope: line.envelope,
        regime: line.regime,
        month: to.key,
        from: from.iso,
        to: to.iso,
        quantity,
        proceeds: { low: quantity * price.low, high: quantity * price.high },
        gain,
        exactCost: Boolean(cost?.exact),
        flags,
      })
    }
  }
  return sales.sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : b.proceeds.high - a.proceeds.high))
}
