import { describe, expect, it } from 'vitest'
import { FAMILIES, buildTriangle, familyOf, targetBarycenter, toPoint, trianglePath } from '../src/lib/charts/triangle.js'

const table = (rows) => ({
  name: 'portfolio',
  columns: ['Asset', 'Sub Asset', 'Account', 'Instrument', 'Assets Master Currency'],
  rows: rows.map(([asset, sub, account, instrument, value]) => ({
    Asset: asset,
    'Sub Asset': sub,
    Account: account,
    Instrument: instrument,
    'Assets Master Currency': value,
  })),
})

describe('triangle rendement, sécurité, liquidité', () => {
  it('chaque famille a des parts qui font 1, dans le triangle', () => {
    for (const family of FAMILIES) {
      expect(family.r + family.s + family.l, family.key).toBeCloseTo(1)
      const [x, y] = toPoint(family)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(x).toBeGreaterThanOrEqual(y / Math.sqrt(3) - 1e-9)
      expect(x).toBeLessThanOrEqual(1 - y / Math.sqrt(3) + 1e-9)
    }
  })

  it('range les lignes par famille', () => {
    expect(familyOf({ asset: 'public equity', account: 'cto' })).toBe('equity')
    expect(familyOf({ asset: 'public equity', account: 'per' })).toBe('equityLocked')
    expect(familyOf({ asset: 'public equity', account: 'pea' })).toBe('equity')
    expect(familyOf({ asset: 'fiat', subAsset: 'euro', account: 'livret:LEP' })).toBe('cash')
    expect(familyOf({ asset: 'real estate', subAsset: 'euro', account: 'rp' })).toBe('realEstate')
    expect(familyOf({ asset: 'real estate', subAsset: 'scpi' })).toBe('scpi')
    expect(familyOf({ asset: 'obligations', subAsset: 'court terme' })).toBe('bondShort')
    expect(familyOf({ asset: 'bond', subAsset: 'government 10y' })).toBe('bondLong')
    expect(familyOf({ asset: 'commodity', subAsset: 'gold' })).toBe('gold')
    expect(familyOf({ asset: 'commodity', subAsset: 'corn' })).toBe('commodity')
    expect(familyOf({ asset: 'crypto', subAsset: 'bitcoin' })).toBe('crypto')
    expect(familyOf({ asset: 'exotic', subAsset: 'collectible' })).toBe('collectible')
    expect(familyOf({ asset: 'managed futures' })).toBe('alternative')
    expect(familyOf({ asset: 'depreciating', subAsset: 'vehicule' })).toBe('excluded')
    expect(familyOf({ asset: 'mystère' })).toBeNull()
  })

  it('barycentre pondéré par les montants, véhicules à part', () => {
    const model = buildTriangle(
      table([
        ['fiat', 'euro', 'livret', 'livret A', 300],
        ['crypto', 'bitcoin', 'wallet', 'bitcoin', 100],
        ['depreciating', 'vehicule', 'vehicule', 'voiture', 1000],
        ['fiat', 'euro', 'cto', 'investment pool', -50], // dette : ignorée
      ]),
    )
    const cash = FAMILIES.find((family) => family.key === 'cash')
    const crypto = FAMILIES.find((family) => family.key === 'crypto')
    expect(model.barycenter.r).toBeCloseTo(0.75 * cash.r + 0.25 * crypto.r)
    expect(model.barycenter.s).toBeCloseTo(0.75 * cash.s + 0.25 * crypto.s)
    expect(model.barycenter.r + model.barycenter.s + model.barycenter.l).toBeCloseTo(1)
    expect(model.excluded).toEqual(['Depreciating'])
    expect(model.points.filter((point) => point.held).map((point) => point.key)).toEqual(['cash', 'crypto'])
    expect(JSON.stringify(model.points)).not.toContain('"value"') // aucun montant ne sort
  })
})

describe('triangle en brut et en net', () => {
  const portfolio = {
    name: 'portfolio',
    columns: ['Asset', 'Sub Asset', 'Account', 'Instrument', 'Assets Master Currency', 'Liabilities Master Currency'],
    rows: [
      { Asset: 'real estate', 'Sub Asset': 'property', Account: 'rp', Instrument: 'maison', 'Assets Master Currency': 200, 'Liabilities Master Currency': '' },
      { Asset: 'real estate', 'Sub Asset': 'euro', Account: 'rp', Instrument: 'prêt', 'Assets Master Currency': '', 'Liabilities Master Currency': -150 },
      { Asset: 'crypto', 'Sub Asset': 'bitcoin', Account: 'wallet', Instrument: 'bitcoin', 'Assets Master Currency': 50, 'Liabilities Master Currency': '' },
      { Asset: 'fiat', 'Sub Asset': 'euro', Account: 'cto', Instrument: 'cash', 'Assets Master Currency': '', 'Liabilities Master Currency': -10 },
    ],
  }
  const share = (model, key) => model.points.find((point) => point.key === key).share

  it('brut : actifs seuls, les dettes ne comptent pas', () => {
    const model = buildTriangle(portfolio, 'gross')
    expect(share(model, 'realEstate')).toBeCloseTo(0.8)
    expect(share(model, 'crypto')).toBeCloseTo(0.2)
    expect(model.dropped).toEqual([])
  })

  it('net : dettes déduites famille par famille, famille négative écartée', () => {
    const model = buildTriangle(portfolio, 'net')
    expect(share(model, 'realEstate')).toBeCloseTo(0.5)
    expect(share(model, 'crypto')).toBeCloseTo(0.5)
    expect(model.points.find((point) => point.key === 'cash').held).toBe(false)
    expect(model.dropped).toHaveLength(1)
    expect(model.barycenter.r + model.barycenter.s + model.barycenter.l).toBeCloseTo(1)
  })
})

describe('triangle : cible et évolution', () => {
  it('la cible suit les familles détenues ; incomplète, elle n’a pas de place', () => {
    const portfolio = table([['commodity', 'gold', '', '', 100]])
    const gold = FAMILIES.find((family) => family.key === 'gold')
    const place = targetBarycenter(portfolio, { basis: 'types', types: { commodity: 100 } })
    expect(place.s).toBeCloseTo(gold.s)
    expect(targetBarycenter(portfolio, { basis: 'types', types: { commodity: 60 } })).toBeNull()
  })

  it('un point par fin d’année passée, sans les lignes d’objectif', () => {
    const history = table([
      ['fiat', '', '', '', 100],
      ['crypto', '', '', '', 100],
      ['', '', '', '', 999],
    ])
    history.columns = ['Date', ...history.columns]
    history.rows = history.rows.map((row, i) => ({ Date: ['2024-12-31', '2025-12-31', '2030-12-31'][i], ...row }))
    const path = trianglePath(history, '2026-06-30')
    expect(path.map((point) => point.iso)).toEqual(['2024-12-31', '2025-12-31'])
    expect(path[0].s).toBeGreaterThan(path[1].s)
  })
})
