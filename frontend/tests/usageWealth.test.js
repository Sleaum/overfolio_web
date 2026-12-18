import { describe, expect, it } from 'vitest'
import { DEFAULT_USAGE, cleanUsage, isUsage, splitUsage, subtypesOf, toggleUsage, withoutUsage } from '../src/lib/usageWealth.js'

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

  it('aucun sous-type d’usage : tout est financier', () => {
    expect(splitUsage(portfolio, [], 'net')).toEqual({ financial: 235000, usage: 0, subtypes: [] })
  })

  it('sans colonne Sub Asset : rien', () => {
    expect(splitUsage({ columns: ['Asset', 'Assets Master Currency'], rows: [] }, DEFAULT_USAGE)).toBeNull()
  })
})

describe('withoutUsage, subtypesOf, toggleUsage', () => {
  it('retire les lignes d’usage de la table (écart à la cible, Target)', () => {
    const rest = withoutUsage(portfolio, DEFAULT_USAGE)
    expect(rest.rows.map((row) => row.Instrument)).toEqual(['SCPI', 'World'])
    expect(withoutUsage(portfolio, [])).toBe(portfolio)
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
