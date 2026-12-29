// Explore > Allocation > Legends (/explore/legends) : ce que de grands investisseurs détiennent, d'après leurs
// déclarations trimestrielles à la SEC (GET /api/legends/, backend/legends), et ce que tu as en commun avec eux.
// La page Compare (/explore/compare) y met tes actions détenues en direct face aux leurs.
// Fonctions pures, testées dans tests/legends.test.js.

import { findColumn, rowsOf, toNumber } from './aggregate.js'
import { amountTable } from './amounts.js'
import { axisAmountFormatter } from './format.js'
import { shortTicker } from './lineKeys.js'

/** Lignes montrées par investisseur et dans « Les plus partagées ». */
export const TOP = 10
const SHARED = 8

/** Places américaines dans la colonne Ticker (« NASDAQ:AAPL ») : le symbole y a le même sens que dans la déclaration. */
const US_EXCHANGES = new Set(['NASDAQ', 'NYSE', 'NYSEARCA', 'NYSEAMERICAN', 'AMEX', 'BATS', 'OTCMKTS'])

const LEGAL = /\b(inc|incorporated|corp|corporation|co|company|ltd|limited|plc|llc|lp|sa|nv|ag|se|holdings?|group|the|class|cl|adr|ads)\b/g

/** Nom réduit pour comparer : minuscules, sans accents, ponctuation ni forme juridique. */
export const plainName = (text) =>
  String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’.]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9&]+/g, ' ')
    .replace(LEGAL, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** « Apple » désigne-t-il cette société ? Même nom, ou le nom suivi d'une précision (« Alphabet A », « Visa Inc. »). */
const sameName = (yours, theirs) => theirs !== '' && (yours === theirs || yours.startsWith(`${theirs} `))

/**
 * Ta ligne est-elle cette position ? Par le symbole s'il est coté aux États-Unis (« NASDAQ:GOOGL ») ; sans place de
 * cotation, un symbole peut désigner une autre société ailleurs : il faut que ton instrument porte aussi ce symbole ou
 * le même premier mot. Sinon par le nom, ce qui reconnaît une cotation européenne.
 */
export function isSame(line, position) {
  const [place, code] = line.ticker.includes(':') ? line.ticker.split(':').map((part) => part.trim().toUpperCase()) : ['', shortTicker(line.ticker).toUpperCase()]
  const theirs = plainName(position.name)
  if (code && position.tickers.includes(code)) {
    if (US_EXCHANGES.has(place)) return true
    if (!place && line.names.some((name) => name.toUpperCase() === code || plainName(name).split(' ')[0] === theirs.split(' ')[0])) return true
  }
  return line.names.some((name) => sameName(plainName(name), theirs))
}

/** Lignes de portfolio à comparer : { lines: [{ names, ticker, value }], total }, montants bruts (sans les dettes). */
export function yourLines(portfolio) {
  if (!portfolio) return { lines: [], total: 0 }
  const table = amountTable(portfolio, 'gross')
  const [instrument, name, ticker, value] = [['Instrument'], ['Name'], ['Ticker'], ['Assets Master Currency']].map((names) => findColumn(table.columns, names))
  const lines = rowsOf(table).map((row) => ({
    names: [instrument, name].map((column) => (column ? String(row[column] ?? '').trim() : '')).filter(Boolean),
    ticker: ticker ? String(row[ticker] ?? '').trim() : '',
    value: value ? Math.max(toNumber(row[value]), 0) : 0,
  })).filter((line) => line.value > 0)
  return { lines, total: lines.reduce((sum, line) => sum + line.value, 0) }
}

/** Ce que tu as en commun avec un investisseur : { positions, theirs, yours } ; parts de son portefeuille et du tien. */
export function inCommon(investor, { lines, total }) {
  const positions = investor.positions.filter((position) => lines.some((line) => isSame(line, position)))
  const value = lines.filter((line) => positions.some((position) => isSame(line, position))).reduce((sum, line) => sum + line.value, 0)
  return { positions, theirs: positions.reduce((sum, position) => sum + position.share, 0), yours: total > 0 ? value / total : 0 }
}

// ---- Compare : tes actions face aux leurs

const EQUITY = new Set(['public equity', 'equity', 'equities', 'stock', 'stocks', 'action', 'actions'])
/** Sous-types qui ne sont pas des actions en direct : leur contenu n'est pas celui d'une société. */
const FUND = /\b(etfs?|etns?|etcs?|funds?|fonds|opcvm|sicav|trackers?|index|options?|warrants?|futures?)\b/i

/** Tes actions détenues en direct (ni ETF, ni fonds) : { lines, total, share } ; `share` : leur part de tes placements. */
export function yourStocks(portfolio) {
  if (!portfolio) return { lines: [], total: 0, share: 0 }
  const asset = findColumn(portfolio.columns, ['Asset'])
  const sub = findColumn(portfolio.columns, ['Sub Asset'])
  const text = (row, column) => (column ? String(row[column] ?? '').trim().toLowerCase() : '')
  const direct = portfolio.rows.filter((row) => EQUITY.has(text(row, asset)) && !FUND.test(text(row, sub)))
  const { lines, total } = yourLines({ ...portfolio, rows: direct })
  const all = yourLines(portfolio).total
  return { lines, total, share: all > 0 ? total / all : 0 }
}

/** Poids d'une position dans tes actions. */
const yourWeight = (position, { lines, total }) => (total > 0 ? lines.filter((line) => isSame(line, position)).reduce((sum, line) => sum + line.value, 0) / total : 0)

/**
 * Investisseurs du plus proche au plus éloigné de tes actions : [{ investor, overlap, count }]. `overlap` : part commune
 * aux deux portefeuilles, la plus petite des deux parts de chaque société (1 : les mêmes sociétés aux mêmes poids).
 */
export function compareLegends(investors, stocks) {
  return investors
    .map((investor) => {
      const common = investor.positions.map((position) => Math.min(position.share, yourWeight(position, stocks))).filter((share) => share > 0)
      return { investor, overlap: common.reduce((sum, share) => sum + share, 0), count: common.length }
    })
    .sort((a, b) => b.overlap - a.overlap || b.count - a.count)
}

/** Sociétés à comparer : celles que vous avez tous les deux, puis ses plus grosses lignes : [{ key, label, yours, theirs }]. */
export function companyRows(investor, stocks, count = TOP) {
  const rows = investor.positions.map((position) => ({ key: position.id, label: position.name, yours: yourWeight(position, stocks), theirs: position.share }))
  const common = rows.filter((row) => row.yours > 0).sort((a, b) => Math.min(b.yours, b.theirs) - Math.min(a.yours, a.theirs))
  return [...common, ...rows.filter((row) => !(row.yours > 0))].slice(0, Math.max(count, common.length))
}

/** Part des dix premières lignes dans le portefeuille déclaré. */
export const topShare = (investor) => investor.positions.slice(0, TOP).reduce((sum, position) => sum + position.share, 0)

/** Mouvements du trimestre, du plus parlant au moins : nouvelles lignes, vendues, puis les plus grosses variations. */
export function moves(investor, count = 8) {
  const { positions, sold } = investor
  const changed = positions
    .filter((position) => position.move === 'add' || position.move === 'cut')
    .filter((position) => Math.abs(position.change) >= 0.01)
    .sort((a, b) => Math.abs(b.change) * b.share - Math.abs(a.change) * a.share)
  const fresh = positions.filter((position) => position.move === 'new')
  const all = [...fresh, ...sold.map((item) => ({ ...item, move: 'sold', change: null })), ...changed]
  return { list: all.slice(0, count), more: Math.max(all.length - count, 0) }
}

/** Sociétés détenues par plusieurs investisseurs, de la plus partagée à la moins : [{ position, holders }]. */
export function mostShared(investors) {
  const companies = new Map()
  for (const investor of investors) {
    for (const position of investor.positions) {
      const entry = companies.get(position.id) ?? { position, holders: [], weight: 0 }
      entry.holders.push(investor.key)
      entry.weight += position.share
      companies.set(position.id, entry)
    }
  }
  return [...companies.values()]
    .filter((entry) => entry.holders.length > 1)
    .sort((a, b) => b.holders.length - a.holders.length || b.weight - a.weight)
    .slice(0, SHARED)
}

/** Fin du trimestre d'après `period`, et sa date limite de déclaration (45 jours, reportée au lundi) : "AAAA-MM-JJ". */
export function nextFiling(period) {
  const [year, month] = period.split('-').map(Number)
  const limit = new Date(Date.UTC(year, month + 3, 45)) // le jour 0 du mois suivant est la fin du trimestre
  while (limit.getUTCDay() === 0 || limit.getUTCDay() === 6) limit.setUTCDate(limit.getUTCDate() + 1)
  return limit.toISOString().slice(0, 10)
}

/** Montant public en dollars, jamais masqué par Privacy : « 304 Md $US ». */
export const dollars = (value) => axisAmountFormatter(value, 'USD', { mask: false })(value)
