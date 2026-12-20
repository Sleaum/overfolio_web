import { describe, expect, it } from 'vitest'
import { bracketTax, devolution, estateParams, reserveShare, residenceValue, spouseOptions, succession, taxByChildren, usufructShare } from '../src/lib/estate.js'
import { RULES, rule, ruleOf } from '../src/lib/estateRules.js'
import { cleanEstate } from '../src/lib/estateSettings.js'

const TODAY = '2026-12-20'
const brackets = rule('fr.directLine.brackets', { date: TODAY })
// Familles et montants fictifs
const kids = (count, extra = {}) => Array.from({ length: count }, () => ({ common: true, ...extra }))

describe('règles datées', () => {
  it('une règle en discussion ne s’applique que si on la demande', () => {
    RULES.push({ id: 'test.rule', value: 1, source: 'test' }, { id: 'test.rule', value: 2, source: 'test', status: 'proposed' })
    expect(rule('test.rule', { date: TODAY })).toBe(1)
    expect(rule('test.rule', { date: TODAY, proposed: true })).toBe(2)
    RULES.splice(-2, 2)
    expect(ruleOf('test.rule')).toBeNull()
  })

  it('une règle datée ne s’applique qu’entre ses dates', () => {
    RULES.push({ id: 'test.dated', value: 3, source: 'test', from: '2025-02-15', to: '2026-12-31' })
    expect(rule('test.dated', { date: '2026-12-31' })).toBe(3)
    expect(rule('test.dated', { date: '2027-01-01' })).toBeNull()
    RULES.splice(-1, 1)
  })
})

describe('barème en ligne directe', () => {
  it('tests d’ancrage', () => {
    expect(bracketTax(100000, brackets)).toBe(18194.35)
    expect(bracketTax(50000, brackets)).toBe(8194.35)
    expect(bracketTax(0, brackets)).toBe(0)
    // 400 000 € à un enfant unique : 300 000 € taxables
    const one = succession({ estate: 400000, status: 'single', children: kids(1), today: TODAY })
    expect(one.tax).toBe(58194.35)
  })

  it('tout en haut du barème : 45 %', () => {
    const top = bracketTax(2000000, brackets)
    expect(top).toBeCloseTo(bracketTax(1805677, brackets) + (2000000 - 1805677) * 0.45, 2)
  })
})

describe('qui reçoit quoi', () => {
  it('réserve et usufruit', () => {
    expect([1, 2, 3, 4].map((n) => reserveShare(n))).toEqual([1 / 2, 2 / 3, 3 / 4, 3 / 4])
    expect(usufructShare(20)).toBe(0.9)
    expect(usufructShare(21)).toBe(0.8)
    expect(usufructShare(65)).toBe(0.4)
    expect(usufructShare(95)).toBe(0.1)
  })

  it('options du conjoint', () => {
    expect(spouseOptions({ status: 'married', children: kids(2) })).toEqual(['quarter', 'usufruct'])
    expect(spouseOptions({ status: 'married', children: [{ common: true }, { common: false }] })).toEqual(['quarter'])
    expect(spouseOptions({ status: 'married', children: kids(1), lastSurvivor: true })).toEqual(['available', 'mixed', 'usufruct'])
    expect(spouseOptions({ status: 'pacs', children: kids(1) })).toEqual([])
  })

  it('parts selon la famille', () => {
    expect(devolution({ status: 'single', children: kids(2) }).children.full).toBe(1)
    expect(devolution({ status: 'single', children: [] })).toBeNull()
    const quarter = devolution({ status: 'married', children: kids(2) })
    expect([quarter.option, quarter.spouse.full, quarter.children.full]).toEqual(['quarter', 0.25, 0.75])
    const available = devolution({ status: 'married', children: kids(2), lastSurvivor: true, spouseOption: 'available' })
    expect(available.spouse.full).toBeCloseTo(1 / 3)
    const pacs = devolution({ status: 'pacs', children: kids(1), will: true })
    expect([pacs.spouse.full, pacs.children.full]).toEqual([0.5, 0.5])
    expect(devolution({ status: 'pacs', children: kids(1) }).note).toBe('noWill')
    expect(devolution({ status: 'married', children: [] }).note).toBe('noParents')
  })
})

describe('succession', () => {
  it('600 000 € entre 4 enfants : 50 000 € taxés chacun', () => {
    const r = succession({ estate: 600000, status: 'single', children: kids(4), today: TODAY })
    expect(r.heirs).toHaveLength(4)
    expect(r.heirs[0].taxable).toBe(50000)
    expect(r.heirs[0].tax).toBe(8194.35)
    expect(r.tax).toBeCloseTo(4 * 8194.35, 2)
    expect(r.net).toBeCloseTo(600000 - r.tax, 2)
  })

  it('conjoint en usufruit : les enfants paient sur la nue-propriété', () => {
    const params = { estate: 1000000, status: 'married', children: kids(2), spouseOption: 'usufruct', today: TODAY }
    expect(succession(params).reason).toBe('spouseAge')
    const r = succession({ ...params, spouseAge: 65 })
    expect(r.usufruct).toBe(0.4)
    const [spouse, child] = r.heirs
    expect(spouse.tax).toBe(0)
    expect(spouse.received).toBe(400000)
    // Chaque enfant : 60 % / 2 = 300 000 €, 200 000 € taxables
    expect(child.received).toBe(300000)
    expect(child.tax).toBe(bracketTax(200000, brackets))
  })

  it('résidence principale : 20 % de moins si la famille l’occupe', () => {
    const base = { estate: 500000, residence: 300000, children: kids(1), today: TODAY }
    const alone = succession({ ...base, status: 'single' })
    expect(alone.cut).toBe(0)
    const minor = succession({ ...base, status: 'single', children: [{ minor: true }] })
    expect(minor.cut).toBe(60000)
    expect(minor.heirs[0].taxable).toBe(500000 - 60000 - 100000)
  })

  it('handicap : abattement en plus', () => {
    const r = succession({ estate: 300000, status: 'single', children: [{ disabled: true }], today: TODAY })
    expect(r.heirs[0].allowance).toBe(259325)
    expect(r.heirs[0].taxable).toBe(40675)
  })

  it('rien à transmettre, ou hors du calcul', () => {
    expect(succession({ estate: -10, status: 'single', children: kids(1), today: TODAY }).reason).toBe('noEstate')
    expect(succession({ estate: 10, status: 'single', children: [], today: TODAY }).reason).toBe('outOfScope')
  })

  it('droits selon le nombre d’enfants', () => {
    const rows = taxByChildren({ estate: 800000, status: 'single', today: TODAY })
    expect(rows.map((row) => row.count)).toEqual([1, 2, 3, 4, 5])
    for (let i = 1; i < rows.length; i += 1) expect(rows[i].tax).toBeLessThan(rows[i - 1].tax)
  })
})

describe('réglages et patrimoine', () => {
  it('estateParams : part, âges, mineurs', () => {
    const p = estateParams(
      { status: 'married', share: 50, spouseBirthYear: 1970, children: [{ birthYear: 2015 }, { birthYear: 2000 }] },
      { wealth: 800000, residence: 400000, today: TODAY },
    )
    expect([p.estate, p.residence, p.spouseAge]).toEqual([400000, 200000, 56])
    expect(p.children.map((child) => child.minor)).toEqual([true, false])
  })

  it('résidence : l’immobilier d’usage, net de son prêt', () => {
    const portfolio = {
      columns: ['Asset', 'Sub Asset', 'Ticker', 'Envelope', 'Assets Master Currency', 'Liabilities Master Currency'],
      rows: [
        { Asset: 'Real Estate', 'Sub Asset': 'Residence', Ticker: '€', Envelope: 'Home', 'Assets Master Currency': 300000, 'Liabilities Master Currency': 0 },
        { Asset: 'Real Estate', 'Sub Asset': 'Loan', Ticker: '€', Envelope: 'Home', 'Assets Master Currency': 0, 'Liabilities Master Currency': -100000 },
        { Asset: 'Stock', 'Sub Asset': 'ETF', Ticker: 'CW8', Envelope: 'PEA', 'Assets Master Currency': 50000, 'Liabilities Master Currency': 0 },
      ],
    }
    expect(residenceValue(portfolio, ['Residence'])).toBe(200000)
    expect(residenceValue(null, [])).toBe(0)
  })

  it('cleanEstate suit le schéma', () => {
    expect(cleanEstate(null)).toEqual({})
    expect(cleanEstate({ status: 'pacs', children: [{ birthYear: 2010, common: null }] })).toEqual({ status: 'pacs', children: [{ birthYear: 2010 }] })
    for (const bad of [[], { status: 'divorced' }, { share: 150 }, { children: [{ name: 'A' }] }, { other: 1 }, { spouseBirthYear: 1980.5 }]) {
      expect(cleanEstate(bad)).toBeNull()
    }
  })
})
