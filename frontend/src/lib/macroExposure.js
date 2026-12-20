// Macro > Megatrends : où sont tes actions, zone par zone, face au poids de chaque zone dans l'économie mondiale.
// Fonctions pures, testables sans navigateur (tests/macroBoard.test.js).
//
// - tes actions : les lignes de portfolio dont le type d'actif est une action (EQUITY de lib/strategy.js), montant
//   positif ; un ETF dont l'indice est connu (colonne Index, sinon Instrument, Name ou Ticker : fundMatcher de
//   lib/funds.js) est réparti entre les pays de son indice (GET /api/funds/), comme sur Strategy ; sinon sa colonne Area ;
// - chaque pays va dans sa case : États-Unis, France, le reste de la zone euro, Chine, Thaïlande, ou « le reste »
//   (autres pays, régions comme « World » ou « Europe », Area vide) ;
// - poids dans l'économie mondiale : le PIB en dollars de chaque zone, divisé par celui du monde (Banque mondiale).

import { findColumn, rowsOf, toNumber } from './aggregate.js'
import { countryCode } from './countries.js'
import { exposuresOf, fundMatcher } from './funds.js'
import { EQUITY } from './strategy.js'

/** Pays de la zone euro (2026, 21 pays avec la Bulgarie), hors France. */
export const EURO_COUNTRIES = new Set(['AT', 'BE', 'BG', 'CY', 'DE', 'EE', 'ES', 'FI', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK'])

/** Cases de la comparaison, dans l'ordre du tableau. */
export const EXPOSURE_BUCKETS = ['US', 'FR', 'EA', 'CN', 'TH', 'OTHER']

/** Case d'un code pays ISO (null : le reste). */
export function bucketOf(code) {
  if (code === 'US' || code === 'FR' || code === 'CN' || code === 'TH') return code
  return code && EURO_COUNTRIES.has(code) ? 'EA' : 'OTHER'
}

const text = (value) => (value === null || value === undefined ? '' : String(value).trim())

/**
 * Tes actions par case : { total, amounts: { case: montant }, shares: { case: part de 0 à 1 } }, ou null (pas de
 * table, pas de colonne de montant, pas d'action).
 */
export function equityExposure(portfolio, funds = []) {
  if (!portfolio) return null
  const value = findColumn(portfolio.columns, ['Assets Master Currency'])
  const asset = findColumn(portfolio.columns, ['Asset'])
  if (!value || !asset) return null
  const area = findColumn(portfolio.columns, ['Area'])
  const columns = Object.fromEntries(['Index', 'Instrument', 'Name', 'Ticker'].map((name) => [name, findColumn(portfolio.columns, [name])]))
  const match = fundMatcher(funds)
  const amounts = Object.fromEntries(EXPOSURE_BUCKETS.map((bucket) => [bucket, 0]))
  let total = 0
  for (const row of rowsOf(portfolio)) {
    const amount = toNumber(row[value])
    if (!(amount > 0) || !EQUITY.has(text(row[asset]).toLowerCase())) continue
    total += amount
    const cell = (name) => (columns[name] ? text(row[columns[name]]) : '')
    const fund = match({ index: cell('Index'), texts: [cell('Instrument'), cell('Name')].filter(Boolean), tickers: [cell('Ticker')].filter(Boolean) })
    const parts = exposuresOf(fund, 'area')
    if (parts) {
      const sum = parts.reduce((acc, [, share]) => acc + share, 0) || 1
      for (const [name, share] of parts) amounts[bucketOf(countryCode(name))] += (amount * share) / sum
    } else {
      amounts[bucketOf(area ? countryCode(text(row[area])) : null)] += amount
    }
  }
  if (!(total > 0)) return null
  return { total, amounts, shares: Object.fromEntries(EXPOSURE_BUCKETS.map((bucket) => [bucket, amounts[bucket] / total])) }
}

/**
 * Poids de chaque case dans le PIB mondial en dollars, la dernière année où le monde et toutes les zones sont connus :
 * { year, shares: { case: part } } ; la zone euro sans la France ; « le reste » : ce qui manque pour faire 100 %.
 * `gdp` : points annuels du PIB en dollars par zone (EA, FR, US, CN, TH, WLD) ; null s'il en manque.
 */
export function gdpShares(gdp) {
  const zones = ['US', 'FR', 'EA', 'CN', 'TH', 'WLD']
  const byYear = zones.map((zone) => new Map(gdp?.[zone] ?? []))
  const world = gdp?.WLD ?? []
  for (let i = world.length - 1; i >= 0; i -= 1) {
    const period = world[i][0]
    if (!byYear.every((map) => map.has(period))) continue
    const [us, fr, ea, cn, th, total] = byYear.map((map) => map.get(period))
    if (!(total > 0)) continue
    const shares = { US: us / total, FR: fr / total, EA: Math.max(0, ea - fr) / total, CN: cn / total, TH: th / total }
    shares.OTHER = Math.max(0, 1 - Object.values(shares).reduce((sum, share) => sum + share, 0))
    return { year: Number(period.slice(0, 4)), shares }
  }
  return null
}

/** Population d'une zone en `year` (points annuels), ou null. */
export function populationIn(points, year) {
  const found = (points ?? []).find(([period]) => period.startsWith(`${year}-`))
  return found ? found[1] : null
}
