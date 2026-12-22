import { describe, expect, it } from 'vitest'
import { beneficiaryShares, bracketTax, succession } from '../src/lib/estate.js'
import { assetLines, assetTotals, defaultRegime, lineKey, lineTaxes } from '../src/lib/estateAssets.js'
import { rule } from '../src/lib/estateRules.js'

const TODAY = '2026-12-20'
const brackets = rule('fr.directLine.brackets', { date: TODAY })
const kids = (count) => Array.from({ length: count }, () => ({ common: true }))

// Portefeuille fictif
const portfolio = {
  columns: ['Asset', 'Sub Asset', 'Instrument', 'Ticker', 'Envelope', 'Assets Master Currency', 'Liabilities Master Currency'],
  rows: [
    { Asset: 'Real Estate', 'Sub Asset': 'Residence', Instrument: 'Maison', Ticker: '€', Envelope: 'Home', 'Assets Master Currency': 300000, 'Liabilities Master Currency': 0 },
    { Asset: 'Real Estate', 'Sub Asset': 'Loan', Instrument: 'Prêt', Ticker: '€', Envelope: 'Home', 'Assets Master Currency': 0, 'Liabilities Master Currency': -100000 },
    { Asset: 'Public Equity', 'Sub Asset': 'ETF', Instrument: 'Monde', Ticker: 'IWDA', Envelope: 'Assurance vie Alpha', 'Assets Master Currency': 120000, 'Liabilities Master Currency': 0 },
    { Asset: 'Fiat', 'Sub Asset': 'euro', Instrument: 'Fonds euros', Ticker: '€', Envelope: 'Assurance vie Alpha', 'Assets Master Currency': 80000, 'Liabilities Master Currency': 0 },
    { Asset: 'Public Equity', 'Sub Asset': 'ETF', Instrument: 'Monde', Ticker: 'CW8', Envelope: 'PEA', 'Assets Master Currency': 50000, 'Liabilities Master Currency': 0 },
  ],
}

describe('régime de chaque ligne', () => {
  it('par défaut : assurance vie, résidence, succession', () => {
    expect(defaultRegime({ envelope: 'Assurance vie Alpha' })).toBe('lifeInsurance')
    expect(defaultRegime({ envelope: 'Home', usageRealEstate: true })).toBe('residence')
    expect(defaultRegime({ envelope: 'PEA' })).toBe('estate')
  })

  it('lignes regroupées, régime choisi', () => {
    const lines = assetLines(portfolio, ['Residence'], { [lineKey('PEA', 'Monde')]: 'notMine' })
    const byKey = Object.fromEntries(lines.map((line) => [line.key, line]))
    expect(byKey['Home|Maison'].regime).toBe('residence')
    expect(byKey['Home|Prêt'].regime).toBe('residence')
    expect(byKey['Home|Prêt'].value).toBe(-100000)
    expect(byKey['Assurance vie Alpha|Monde'].regime).toBe('lifeInsurance')
    expect(byKey['PEA|Monde']).toMatchObject({ auto: 'estate', regime: 'notMine' })
    expect(assetLines(null, [])).toEqual([])
  })

  it('totaux : ta part de la succession, l’assurance vie en entier, par contrat', () => {
    const lines = assetLines(portfolio, ['Residence'])
    const totals = assetTotals(lines, { share: 0.5, contracts: { 'Assurance vie Alpha': { after70: 10000, beneficiaries: 'half' } } })
    expect(totals.estate).toBe((300000 - 100000 + 50000) * 0.5)
    expect(totals.residence).toBe(100000)
    expect(totals.residenceGross).toBe(150000) // la maison, avant son prêt
    expect(totals.insurance).toEqual([{ key: 'Assurance vie Alpha', value: 200000, after70: 10000, after70Value: null, beneficiaries: 'half' }])
  })
})

describe('assurance vie', () => {
  it('bénéficiaires', () => {
    expect(beneficiaryShares('children', { hasSpouse: true, count: 2 })).toEqual({ 'child-0': 0.5, 'child-1': 0.5 })
    expect(beneficiaryShares('spouse', { hasSpouse: true, count: 2 })).toEqual({ spouse: 1 })
    expect(beneficiaryShares('half', { hasSpouse: true, count: 1 })).toEqual({ spouse: 0.5, 'child-0': 0.5 })
    expect(beneficiaryShares('spouse', { hasSpouse: false, count: 1 })).toEqual({ 'child-0': 1 })
    expect(beneficiaryShares('children', { hasSpouse: true, count: 0 })).toEqual({ spouse: 1 })
  })

  it('les gains des primes versées après 70 ans ne paient rien (990 I ni 757 B)', () => {
    const contract = { key: 'A', value: 600000, after70: 300000, beneficiaries: 'children' }
    const heir = (insurance) => succession({ estate: 100000, insurance: [insurance], status: 'single', children: kids(1), today: TODAY })
    // 300 000 € de primes après 70 ans, qui valent 600 000 € : rien au titre de l'article 990 I
    const all = heir({ ...contract, after70Value: 600000 })
    expect(all.insuranceTax).toBe(0)
    expect(all.estateTax).toBe(bracketTax(100000 + 300000 - 30500 - 100000, brackets))
    expect(all.heirs[0].insurance).toBe(600000)
    expect(all.net).toBe(700000 - all.tax)
    // Sans cette valeur, le reste du contrat compte comme versé avant 70 ans ; jamais plus que le contrat
    expect(heir(contract).insuranceTax).toBe(29500)
    expect(heir({ ...contract, after70Value: 900000 }).insuranceTax).toBe(0)
    // Contrat en perte : on ne taxe pas plus que ce qui reste
    expect(heir({ ...contract, value: 200000 }).contracts[0]).toMatchObject({ after70: 200000, tax990: 0 })
  })

  it('avant 70 ans : 152 500 € par bénéficiaire, puis 20 %', () => {
    const r = succession({ estate: 0, insurance: [{ key: 'A', value: 400000, after70: 0, beneficiaries: 'children' }], status: 'single', children: kids(2), today: TODAY })
    expect(r.estate).toBe(0)
    expect(r.insurance).toBe(400000)
    expect(r.heirs.map((heir) => heir.insuranceTax)).toEqual([9500, 9500])
    expect(r.insuranceTax).toBe(19000)
    expect(r.contracts[0].tax990).toBeCloseTo(19000, 2)
  })

  it('au-delà de 700 000 € taxables : 31,25 %', () => {
    const r = succession({ estate: 0, insurance: [{ key: 'A', value: 1000000, beneficiaries: 'children' }], status: 'single', children: kids(1), today: TODAY })
    expect(r.heirs[0].insuranceTax).toBeCloseTo(700000 * 0.2 + (1000000 - 152500 - 700000) * 0.3125, 2)
  })

  it('conjoint exonéré', () => {
    const r = succession({ estate: 0, insurance: [{ key: 'A', value: 500000, beneficiaries: 'spouse' }], status: 'married', children: kids(1), today: TODAY })
    expect(r.tax).toBe(0)
    expect(r.heirs[0]).toMatchObject({ key: 'spouse', insurance: 500000, tax: 0 })
  })

  it('après 70 ans : 30 500 € pour tous, puis dans la part taxée', () => {
    const r = succession({ estate: 100000, insurance: [{ key: 'A', value: 100000, after70: 50000, beneficiaries: 'children' }], status: 'single', children: kids(1), today: TODAY })
    const child = r.heirs[0]
    expect(child.insuranceTax).toBe(0) // 50 000 € avant 70 ans, sous les 152 500 €
    expect(child.taxable).toBe(100000 + 19500 - 100000)
    expect(child.estateTax).toBe(bracketTax(19500, brackets))
    expect(r.contracts[0].taxable757).toBeCloseTo(19500, 6)
  })
})

describe('pacte Dutreil et droits par ligne', () => {
  it('75 % de la valeur des parts exonérés', () => {
    const r = succession({ estate: 500000, dutreil: 400000, status: 'single', children: kids(1), today: TODAY })
    expect(r.dutreilCut).toBe(300000)
    expect(r.heirs[0].taxable).toBe(500000 - 300000 - 100000)
  })

  it('les droits de succession se répartissent entre les lignes', () => {
    const lines = [
      { key: 'a', regime: 'estate', value: 300000 },
      { key: 'b', regime: 'estate', value: 100000 },
      { key: 'c', regime: 'lifeInsurance', envelope: 'AV', value: 400000 },
    ]
    const totals = assetTotals(lines)
    const r = succession({ ...totals, status: 'single', children: kids(2), today: TODAY })
    const taxes = lineTaxes(lines, { share: 1 }, r)
    expect(taxes.get('a') / taxes.get('b')).toBeCloseTo(3, 6)
    expect(taxes.get('a') + taxes.get('b')).toBeCloseTo(r.estateTax, 6)
    expect(taxes.get('c')).toBeCloseTo(r.insuranceTax, 6)
    expect([...taxes.values()].reduce((sum, tax) => sum + tax, 0)).toBeCloseTo(r.tax, 6)
  })

  it('par ligne, résidence avec un prêt : l’abattement sur la maison, le prêt en entier', () => {
    const lines = assetLines(portfolio, ['Residence'])
    const r = succession({ ...assetTotals(lines), status: 'married', spouseOption: 'quarter', children: kids(1), today: TODAY })
    expect(r.cut).toBe(60000)
    const taxes = lineTaxes(lines, { share: 1 }, r)
    expect(taxes.get('Home|Maison') / taxes.get('Home|Prêt')).toBeCloseTo(240000 / -100000, 6)
    expect([...taxes.values()].reduce((sum, tax) => sum + tax, 0)).toBeCloseTo(r.tax, 6)
  })
})
