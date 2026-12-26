import { describe, expect, it } from 'vitest'
import { averageNet, cleanMarket, marketRows, withAssumption } from '../src/lib/market.js'
import { readPlanSheet } from '../src/lib/planSheet.js'

const portfolio = {
  columns: ['Date', 'Asset', 'Sub Asset', 'Assets Master Currency', 'Liabilities Master Currency'],
  rows: [
    { Date: '2026-01-15', Asset: 'public equity', 'Sub Asset': 'etf', 'Assets Master Currency': 600, 'Liabilities Master Currency': null },
    { Date: '2026-01-15', Asset: 'public equity', 'Sub Asset': 'stocks', 'Assets Master Currency': 200, 'Liabilities Master Currency': null },
    { Date: '2026-01-15', Asset: 'fiat', 'Sub Asset': 'euro', 'Assets Master Currency': 200, 'Liabilities Master Currency': null },
  ],
}

describe('hypothèses de marché', () => {
  it('propose rendement et frais par type, repris par les sous-types', () => {
    const [equity, fiat] = marketRows(portfolio)
    expect(equity).toMatchObject({ key: 'public equity', mu: 7, fees: 0.3, net: 6.7, custom: [] })
    expect(equity.subs.map((sub) => [sub.key, sub.net])).toEqual([['etf', 6.7], ['stocks', 6.7]])
    expect(fiat).toMatchObject({ mu: 2, fees: 0, net: 2 })
  })

  it('pondère un type par ses sous-types, et la moyenne par ta cible si elle fait 100 %', () => {
    let saved = withAssumption({}, 'public equity', 'etf', 'fees', 0.1)
    saved = withAssumption(saved, 'public equity', 'stocks', 'mu', 9)
    const rows = marketRows(portfolio, saved)
    // etf : 7 − 0,1 sur 600 ; stocks : 9 − 0,3 sur 200
    expect(rows[0].net).toBeCloseTo((6.9 * 600 + 8.7 * 200) / 800, 4)
    expect(averageNet(rows)).toBeCloseTo((rows[0].net * 800 + 2 * 200) / 1000, 2)
    expect(averageNet(rows, { 'public equity': 50, fiat: 50 })).toBeCloseTo((rows[0].net + 2) / 2, 2)
    // Cible incomplète : tes montants d'aujourd'hui
    expect(averageNet(rows, { fiat: 50 })).toBe(averageNet(rows))
    expect(averageNet([])).toBeNull()
  })

  it('ne garde que des valeurs valables, et retire une valeur effacée', () => {
    expect(cleanMarket({ assets: { fiat: { mu: null } }, subs: { fiat: {} } })).toEqual({})
    expect(cleanMarket({ assets: { fiat: { mu: 99 } } })).toBeNull()
    expect(cleanMarket({ other: {} })).toBeNull()
    expect(cleanMarket(withAssumption({ assets: { fiat: { mu: 3 } } }, 'fiat', null, 'mu', null))).toEqual({})
  })

  it('donne à la feuille le rendement moyen et les hypothèses de chaque actif', () => {
    const sheet = readPlanSheet({ portfolio, market: { assets: { fiat: { mu: 4 } } }, today: '2026-02-01' })
    expect(sheet.rate).toBeCloseTo(0.8 * 6.7 + 0.2 * 4, 2)
    expect(sheet.positions.assets.find((asset) => asset.name === 'fiat').assumption).toMatchObject({ mu: 0.04, fees: false, market: true })
  })
})
