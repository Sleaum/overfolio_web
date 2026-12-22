// Frais de tes placements sur une année (Annual review, components/AnnualFees.vue), d'après la colonne facultative
// Fees (frais annuels en % par an : 0,2 pour 0,2 %) de portfolio, de stock ou de history.
//
// Estimation : chaque relevé de history de la période, ligne par ligne, × le taux de frais de la ligne, au prorata du
// temps jusqu'au relevé suivant (en jours / 365,25). Le taux d'une ligne de history : sa propre colonne Fees, sinon
// celui de portfolio pour le même instrument dans la même enveloppe, puis pour le même instrument, puis celui de stock
// (par instrument ou par ticker). Une ligne sans taux est laissée de côté (livret, immobilier, action en direct…).
//
// Le serveur lit une cellule au format pourcentage dans la bonne unité (backend/googlesheet/services.py). Une feuille
// synchronisée avant garde ses fractions (0,002 pour 0,2 %) jusqu'à la prochaine synchronisation : une colonne dont toutes les
// valeurs sont sous 0,05 et l'une sous 0,01 est lue en fractions (feeScale). Un taux de plus de 10 % est écarté.

import { findColumn, rowsOf } from './aggregate.js'
import { rowAmounts } from './amounts.js'
import { rowsAt } from './annualReview.js'

const MAX_RATE = 10
const DAY = 86400000

const plain = (text) =>
  String(text ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value)

/** Échelle d'une colonne de frais : 100 si elle est en fractions (cellules au format pourcentage), 1 sinon. */
export function feeScale(values) {
  const list = values.filter((value) => isNumber(value) && value > 0)
  if (!list.length) return 1
  return Math.max(...list) < 0.05 && list.some((value) => value < 0.01) ? 100 : 1
}

/** Lecteur des taux d'une table : (ligne) -> taux en % par an, ou null. null sans colonne Fees. */
function feeReader(table) {
  const column = findColumn(table?.columns ?? [], ['Fees'])
  if (!column) return null
  const scale = feeScale(rowsOf(table).map((row) => row[column]))
  return (row) => {
    const value = row[column]
    if (!isNumber(value) || value < 0) return null
    const rate = value * scale
    return rate <= MAX_RATE ? rate : null
  }
}

/**
 * Taux de frais connus (en % par an) : Map « instrument|enveloppe », « instrument » puis « ticker » -> taux.
 * portfolio d'abord (le premier taux trouvé pour une clé reste), puis stock (sans enveloppe).
 */
export function feeRates(portfolio, stock) {
  const rates = new Map()
  const add = (table, withEnvelope) => {
    const read = feeReader(table)
    if (!read) return
    const columns = table.columns ?? []
    const instrument = findColumn(columns, ['Instrument'])
    const envelope = withEnvelope ? findColumn(columns, ['Envelope']) : null
    const ticker = findColumn(columns, ['Ticker'])
    for (const row of rowsOf(table)) {
      const rate = read(row)
      if (rate === null) continue
      const name = instrument ? plain(row[instrument]) : ''
      const keys = [
        name && envelope && plain(row[envelope]) ? `${name}|${plain(row[envelope])}` : '',
        name,
        ticker && plain(row[ticker]) ? `ticker:${plain(row[ticker])}` : '',
      ].filter(Boolean)
      for (const key of keys) if (!rates.has(key)) rates.set(key, rate)
    }
  }
  add(portfolio, true)
  add(stock, false)
  return rates
}

/**
 * Frais de la période `dates` (relevés de history, du départ à l'arrivée : `dates` d'annualReview) :
 * { total, weightedRate (fraction par an), invested (montant moyen des lignes à frais), years (durée), lines } ;
 * `lines` : [{ name, envelope, rate, average, fees }], des plus gros frais aux plus petits.
 * null sans ligne à frais, ou avec moins de deux relevés.
 */
export function yearFees(history, dates, rates) {
  if (!history || !Array.isArray(dates) || dates.length < 2) return null
  const columns = history.columns ?? []
  const instrument = findColumn(columns, ['Instrument'])
  const envelope = findColumn(columns, ['Envelope'])
  const ticker = findColumn(columns, ['Ticker'])
  const own = feeReader(history)
  const amounts = rowAmounts(history)
  const years = (Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / DAY / 365.25
  if (!(years > 0)) return null

  const lines = new Map()
  for (let i = 0; i < dates.length - 1; i += 1) {
    const span = (Date.parse(dates[i + 1]) - Date.parse(dates[i])) / DAY / 365.25
    if (!(span > 0)) continue
    for (const row of rowsAt(history, dates[i])) {
      const value = amounts(row).assets
      if (!(value > 0)) continue
      const name = instrument ? String(row[instrument] ?? '').trim() : ''
      const env = envelope ? String(row[envelope] ?? '').trim() : ''
      const rate =
        own?.(row) ??
        rates.get(`${plain(name)}|${plain(env)}`) ??
        rates.get(plain(name)) ??
        (ticker && row[ticker] ? rates.get(`ticker:${plain(row[ticker])}`) : undefined) ??
        null
      if (rate === null || !name) continue
      const key = `${plain(name)}|${plain(env)}`
      const line = lines.get(key) ?? { name, envelope: env, rate, valueYears: 0, fees: 0 }
      line.rate = rate
      line.valueYears += value * span
      line.fees += (value * rate * span) / 100
      lines.set(key, line)
    }
  }
  if (!lines.size) return null

  const list = [...lines.values()]
    .map((line) => ({ name: line.name, envelope: line.envelope, rate: line.rate, average: line.valueYears / years, fees: line.fees }))
    .sort((a, b) => b.fees - a.fees || b.average - a.average)
  const total = list.reduce((sum, line) => sum + line.fees, 0)
  const valueYears = [...lines.values()].reduce((sum, line) => sum + line.valueYears, 0)
  return {
    total,
    weightedRate: valueYears > 0 ? total / valueYears : 0,
    invested: valueYears / years,
    years,
    lines: list,
  }
}
