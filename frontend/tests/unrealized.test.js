import { describe, expect, it } from 'vitest'
import { unrealizedGains } from '../src/lib/unrealized.js'

const table = (columns, rows) => ({ name: 'portfolio', columns, rows: rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]]))) })
const COLS = ['Asset', 'Instrument', 'Envelope', 'Assets Master Currency', 'Liabilities Master Currency', 'Invested']

describe('plus-values latentes', () => {
  const portfolio = table(COLS, [
    ['public equity', 'ETF MSCI World', 'PEA', 27300, null, 22100],
    ['public equity', 'ETF MSCI World', 'PEA', 700, null, 900], // deuxième achat : additionné
    ['public equity', 'Apple', 'CTO', 6400, null, 4800],
    ['public equity', 'Tesla', 'CTO', 2000, null, 3000],
    ['real estate', 'Apartment', '', 250000, null, 230000],
    ['real estate', 'Loan', '', null, -180000, null], // une dette : pas de plus-value
    ['fiat', 'Savings account', '', 18000, null, null], // sans montant investi
  ])
  const gains = unrealizedGains(portfolio)

  it('compare chaque ligne à ce qui y est investi, lignes identiques additionnées', () => {
    const msci = gains.lines.find((line) => line.name === 'ETF MSCI World')
    expect(msci).toMatchObject({ envelope: 'PEA', invested: 23000, value: 28000, gain: 5000 })
    expect(msci.pct).toBeCloseTo(5000 / 23000)
    expect(gains.lines.map((line) => line.name)).toEqual(['Apartment', 'ETF MSCI World', 'Apple', 'Tesla'])
    expect(gains.lines.at(-1).gain).toBe(-1000)
  })

  it('regroupe par enveloppe et totalise, sur les actifs sans les dettes', () => {
    expect(gains.envelopes.map((group) => [group.name, group.gain, group.count])).toEqual([
      ['', 20000, 1],
      ['PEA', 5000, 1],
      ['CTO', 600, 2],
    ])
    expect(gains.total).toMatchObject({ invested: 260800, value: 286400, gain: 25600 })
    // Le livret n'a pas de montant investi : il n'est pas compté, la couverture le dit
    expect(gains.coverage).toBeCloseTo(286400 / (286400 + 18000))
  })

  it('rien sans colonne Invested ni ligne qui en a un', () => {
    expect(unrealizedGains(table(['Asset', 'Assets Master Currency'], [['fiat', 100]]))).toBeNull()
    expect(unrealizedGains(table(COLS, [['fiat', 'Livret', '', 100, null, null]]))).toBeNull()
    expect(unrealizedGains(null)).toBeNull()
  })
})
