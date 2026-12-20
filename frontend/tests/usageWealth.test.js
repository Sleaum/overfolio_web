import { describe, expect, it } from 'vitest'
import { DEFAULT_USAGE, cleanUsage, isUsage, splitUsage, subtypesOf, toggleUsage, usageTest, withoutUsage } from '../src/lib/usageWealth.js'
import { wealthAt } from '../src/lib/annualReview.js'

const portfolio = {
  columns: ['Asset', 'Sub Asset', 'Instrument', 'Assets Master Currency', 'Liabilities Master Currency'],
  rows: [
    { Asset: 'real estate', 'Sub Asset': 'Residence', Instrument: 'House', 'Assets Master Currency': 300000 },
    { Asset: 'real estate', 'Sub Asset': 'Residence', Instrument: 'Mortgage', 'Liabilities Master Currency': -150000 },
    { Asset: 'real estate', 'Sub Asset': 'SCPI', Instrument: 'SCPI', 'Assets Master Currency': 20000 },
    { Asset: 'depreciating', 'Sub Asset': 'Véhicule', Instrument: 'Car', 'Assets Master Currency': 15000 },
    { Asset: 'public equity', 'Sub Asset': 'ETF', Instrument: 'World', 'Assets Master Currency': 50000 },
  ],
}

describe('cleanUsage', () => {
  it('pas encore choisi : la liste par défaut ; sinon les noms sans doublon', () => {
    expect(cleanUsage(null)).toEqual(DEFAULT_USAGE)
    expect(cleanUsage(undefined)).toEqual(DEFAULT_USAGE)
    expect(cleanUsage([' Residence ', 'residence', 'Vehicle'])).toEqual(['Residence', 'Vehicle'])
    expect(cleanUsage([])).toEqual([])
    expect(cleanUsage('Residence')).toBeNull()
    expect(cleanUsage([''])).toBeNull()
  })
})

describe('splitUsage', () => {
  it('sépare le patrimoine d’usage (majuscules et accents ignorés) du patrimoine financier', () => {
    const gross = splitUsage(portfolio, ['residence', 'Vehicule'], 'gross')
    expect(gross).toEqual({ financial: 70000, usage: 315000, subtypes: ['Residence', 'Véhicule'] })
  })

  it('en net, le prêt de la résidence est retiré de l’usage', () => {
    expect(splitUsage(portfolio, DEFAULT_USAGE, 'net')).toMatchObject({ financial: 70000, usage: 165000 })
  })

  it('aucun sous-type d’usage : seul depreciating (d’usage par nature), sauf choisi en financier', () => {
    expect(splitUsage(portfolio, [], 'net')).toEqual({ financial: 220000, usage: 15000, subtypes: ['Véhicule'] })
    expect(splitUsage(portfolio, ['!depreciating › Véhicule'], 'net')).toEqual({ financial: 235000, usage: 0, subtypes: [] })
  })

  it('sans colonne Sub Asset : rien', () => {
    expect(splitUsage({ columns: ['Asset', 'Assets Master Currency'], rows: [] }, DEFAULT_USAGE)).toBeNull()
  })
})

describe('withoutUsage, subtypesOf, toggleUsage', () => {
  it('retire les lignes d’usage de la table (écart à la cible, Target)', () => {
    const rest = withoutUsage(portfolio, DEFAULT_USAGE)
    expect(rest.rows.map((row) => row.Instrument)).toEqual(['SCPI', 'World'])
    expect(withoutUsage(portfolio, []).rows.map((row) => row.Instrument)).toEqual(['House', 'Mortgage', 'SCPI', 'World'])
    expect(withoutUsage(portfolio, ['!depreciating › Véhicule'])).toBe(portfolio)
  })

  it('liste les sous-types de portfolio, triés', () => {
    expect(subtypesOf(portfolio)).toEqual(['ETF', 'Residence', 'SCPI', 'Véhicule'])
  })

  it('coche et décoche un sous-type', () => {
    expect(toggleUsage(['Residence'], 'SCPI', true)).toEqual(['Residence', 'SCPI'])
    expect(toggleUsage(['Residence', 'SCPI'], 'scpi', false)).toEqual(['Residence'])
    expect(isUsage('VEHICULE', ['Véhicule'])).toBe(true)
  })
})

// Feuille fictive où les dettes de la maison et de la voiture sont rangées sous le sous-type « euro », comme le livret,
// mais dans le même compte que leur bien (colonne Account de la feuille, Envelope une fois lue par le serveur) ; et un
// ancien relevé de history d'avant la colonne Sub Asset
const COLS = ['Date', 'Asset', 'Sub Asset', 'Envelope', 'Instrument', 'Assets Master Currency', 'Liabilities Master Currency']
const line = (date, asset, sub, envelope, instrument, assets, debts) => ({
  Date: date,
  Asset: asset,
  'Sub Asset': sub,
  Envelope: envelope,
  Instrument: instrument,
  'Assets Master Currency': assets,
  'Liabilities Master Currency': debts,
})
const today = [
  line('2026-06-01', 'real estate', 'Residence', 'Maison', 'House', 250000, ''),
  line('2026-06-01', 'real estate', 'euro', 'Maison', 'Plus-value', 40000, ''),
  line('2026-06-01', 'real estate', 'euro', 'Maison', 'Mortgage', '', -150000),
  line('2026-06-01', 'depreciating', 'Véhicule', 'Voiture', 'Car', 18000, ''),
  line('2026-06-01', 'depreciating', 'euro', 'Voiture', 'Car', '', -6000),
  line('2026-06-01', 'fiat', 'euro', 'Livret A', 'Livret A', 12000, ''),
  line('2026-06-01', 'public equity', 'ETF', 'PEA', 'ETF World', 30000, ''),
]
const old = [
  line('2025-06-01', 'real estate', '', 'Maison', 'House', 250000, ''),
  line('2025-06-01', 'real estate', '', 'Maison', 'Mortgage', '', -160000),
  line('2025-06-01', 'fiat', '', 'Livret A', 'Livret A', 10000, ''),
  line('2025-06-01', 'public equity', '', 'PEA', 'ETF World', 25000, ''),
]
const NAMES = ['residence', 'Vehicule']

describe('les lignes qui suivent un bien d’usage', () => {
  const sheet = { columns: COLS, rows: today }

  it('même compte et même type que le bien : son prêt, sa plus-value, le crédit de la voiture ; pas le livret', () => {
    const test = usageTest(sheet, NAMES)
    expect(today.filter(test).map((row) => `${row.Envelope} ${row.Instrument}`)).toEqual([
      'Maison House',
      'Maison Plus-value',
      'Maison Mortgage',
      'Voiture Car',
      'Voiture Car',
    ])
    expect(splitUsage(sheet, NAMES, 'net')).toEqual({ financial: 42000, usage: 152000, subtypes: ['Residence', 'Véhicule'] })
    expect(splitUsage(sheet, NAMES, 'gross')).toMatchObject({ financial: 42000, usage: 308000 })
    expect(withoutUsage(sheet, NAMES).rows.map((row) => row.Instrument)).toEqual(['Livret A', 'ETF World'])
  })

  it('un ancien relevé sans Sub Asset est reconnu d’après les relevés suivants', () => {
    const history = { columns: COLS, rows: [...old, ...today] }
    // Sans la référence : rien n'est reconnu dans l'ancien relevé ; avec tout history : la maison et son prêt
    expect(splitUsage({ columns: COLS, rows: old }, NAMES, 'net')).toMatchObject({ financial: 125000, usage: 0 })
    expect(splitUsage({ columns: COLS, rows: old }, NAMES, 'net', history)).toMatchObject({ financial: 35000, usage: 90000 })
    // Annual review : même base au départ et à l'arrivée
    expect(wealthAt(history, '2025-06-01', NAMES)).toEqual({ gross: 285000, net: 125000, financial: 35000 })
    expect(wealthAt(history, '2026-06-01', NAMES)).toEqual({ gross: 350000, net: 194000, financial: 42000 })
  })

  it('un sous-type large coché (euro) n’emporte que les lignes de même type d’actif de ses enveloppes', () => {
    const extra = [...today, line('2026-06-01', 'fiat', 'euro', 'PEA', 'Cash', 50, '')]
    const rest = withoutUsage({ columns: COLS, rows: extra }, ['euro'])
    // Le PEA garde son ETF ; ses liquidités en euros, cochées, sortent, comme le livret, la maison et la voiture
    // (reliées à leurs dettes en euros)
    expect(rest.rows.map((row) => `${row.Envelope} ${row.Instrument}`)).toEqual(['PEA ETF World'])
  })

  it('une enveloppe vide ne relie rien ; aucun sous-type coché : rien n’est d’usage', () => {
    const loose = {
      columns: COLS,
      rows: [line('2026-06-01', 'real estate', 'Residence', '', 'House', 100000, ''), line('2026-06-01', 'real estate', 'euro', '', 'Works', 5000, '')],
    }
    expect(splitUsage(loose, NAMES, 'net')).toMatchObject({ financial: 5000, usage: 100000 })
    expect(usageTest(sheet, [])(today[0])).toBe(false)
  })
})
