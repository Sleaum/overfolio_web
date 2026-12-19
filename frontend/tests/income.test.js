// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { INCOME_KINDS, incomeKind, readIncome, yearIncome } from '../src/lib/income.js'
import { INCOME_PHONE, incomeColors, incomeKindsOf, incomeMonthsOption } from '../src/lib/charts/income.js'

const COLS = ['Date', 'Type', 'Instrument', 'Envelope', 'Amount']
const table = (rows, columns = COLS) => ({ name: 'income', columns, rows: rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]]))) })

const ROWS = [
  ['2024-06-01', 'Dividend', 'TotalEnergies', 'PEA', 200],
  ['2024-12-31', 'Intérêts', 'Livret A', 'Livret A', 300],
  ['2025-01-01', 'Loyer', 'Appartement', '', 800],
  ['2025-02-01', 'Rent', 'Appartement', '', 800],
  ['2025-05-20', 'Dividende', 'TotalEnergies', 'PEA', 250],
  ['2025-05-28', 'coupon', 'OAT 2030', 'CTO', 50],
  ['2025-12-31', 'Interest', '', 'Livret A', 400],
  ['2025-08-01', 'Remboursement', 'Divers', '', 100],
  ['2025-09-01', 'Dividend', 'Oubli', '', 0], // montant nul : ignoré
  ['', 'Dividend', 'Sans date', '', 10], // sans date : ignoré
  ['2025-10-01', 'Dividend', 'Texte', '', 'beaucoup'], // montant illisible : ignoré
]

describe('type des revenus', () => {
  it('se lit dans la colonne Type, sans majuscules ni accents', () => {
    expect(incomeKind('Dividende')).toBe('dividends')
    expect(incomeKind('DIVIDEND')).toBe('dividends')
    expect(incomeKind('Loyers')).toBe('rents')
    expect(incomeKind('Rent')).toBe('rents')
    expect(incomeKind('Intérêts')).toBe('interest')
    expect(incomeKind('Coupon')).toBe('interest')
    expect(incomeKind('เงินปันผล')).toBe('dividends')
    expect(incomeKind('Prime')).toBe('other')
    expect(incomeKind('')).toBe('other')
    expect(INCOME_KINDS).toEqual(['dividends', 'rents', 'interest', 'other'])
  })
})

describe('revenus de l’année', () => {
  const entries = readIncome(table(ROWS))

  it('garde les lignes datées et chiffrées ; la source est l’instrument, sinon l’enveloppe', () => {
    expect(entries).toHaveLength(8)
    expect(entries.find((entry) => entry.iso === '2025-12-31')).toEqual({ iso: '2025-12-31', kind: 'interest', amount: 400, source: 'Livret A' })
  })

  it('total, année d’avant, types, mois, sources et rendement', () => {
    const r = yearIncome(entries, '2025', 100000)
    expect(r.total).toBe(2400)
    expect(r.count).toBe(6)
    expect(r.previous).toBe(500)
    expect(r.kinds).toEqual([
      { kind: 'dividends', amount: 250, share: 250 / 2400, previous: 200 },
      { kind: 'rents', amount: 1600, share: 1600 / 2400, previous: 0 },
      { kind: 'interest', amount: 450, share: 450 / 2400, previous: 300 },
      { kind: 'other', amount: 100, share: 100 / 2400, previous: 0 },
    ])
    expect(r.months[0].rents).toBe(800)
    expect(r.months[4]).toEqual({ dividends: 250, rents: 0, interest: 50, other: 0 })
    expect(r.sources[0]).toEqual({ name: 'Appartement', amount: 1600, share: 1600 / 2400 })
    expect(r.sources.map((source) => source.name)).toContain('Livret A')
    expect(r.yield).toBeCloseTo(0.024)
  })

  it('sans revenu avant l’année, pas de comparaison ; sans base, pas de rendement', () => {
    const r = yearIncome(entries, '2024')
    expect(r.previous).toBeNull()
    expect(r.kinds.map((item) => item.previous)).toEqual([null, null])
    expect(r.yield).toBeNull()
    expect(yearIncome(entries, '2023')).toBeNull()
  })

  it('rien sans colonne Date ou Amount ; tout en « Autres » sans colonne Type', () => {
    expect(readIncome(null)).toEqual([])
    expect(readIncome(table([['2025-01-01', 10]], ['Date', 'Montant reçu']))).toEqual([])
    const plain = readIncome(table([['2025-01-01', 10]], ['Date', 'Amount']))
    expect(plain).toEqual([{ iso: '2025-01-01', kind: 'other', amount: 10, source: '' }])
  })

  it('graphique : une série par type présent, empilée, douze mois', () => {
    const option = incomeMonthsOption(yearIncome(entries, '2025'))
    expect(option.series.map((serie) => serie.stack)).toEqual(['income', 'income', 'income', 'income'])
    expect(option.series.every((serie) => serie.data.length === 12)).toBe(true)
    expect(option.xAxis.data).toHaveLength(12)
    // Le segment du haut de mai (dividendes puis intérêts) est celui des intérêts : coins arrondis
    expect(option.series[2].data[4].itemStyle).toEqual({ borderRadius: [4, 4, 0, 0] })
    expect(option.series[0].data[4].itemStyle).toBeUndefined()
    expect(option.series[0].data[0].value).toBeNull()
  })

  it('couleurs : une nuance par type présent, bien séparées ; sans légende sur téléphone', () => {
    const only = yearIncome(readIncome(table([['2025-12-31', 'Interest', 'Livret A', '', 400]])), '2025')
    expect(incomeKindsOf(only)).toEqual(['interest'])
    const colors = incomeColors(['dividends', 'rents', 'interest'])
    expect(new Set(Object.values(colors)).size).toBe(3)
    const option = incomeMonthsOption(only)
    expect(option.legend).toBeUndefined()
    expect(INCOME_PHONE.option({ legend: { top: 0 }, grid: { top: 40 } })).toEqual({ legend: undefined, grid: { top: 12 } })
  })
})
