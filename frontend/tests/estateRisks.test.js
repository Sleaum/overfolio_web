import { describe, expect, it } from 'vitest'
import { succession } from '../src/lib/estate.js'
import { assetTotals } from '../src/lib/estateAssets.js'
import { availableAt } from '../src/lib/estateGifts.js'
import { proposedRules, rule } from '../src/lib/estateRules.js'
import { checkState, estateRisks } from '../src/lib/estateRisks.js'

const TODAY = '2026-12-20'
const kids = (count) => Array.from({ length: count }, () => ({ common: true }))
// Lignes fictives, en euros
const lines = [
  { key: 'a', name: 'Maison', asset: 'Real Estate', regime: 'residence', value: 600000 },
  { key: 'b', name: 'Monde', asset: 'Public Equity', regime: 'estate', value: 50000 },
  { key: 'c', name: 'Bitcoin', asset: 'Crypto', regime: 'estate', value: 100000 },
  { key: 'd', name: 'Contrat', asset: 'Public Equity', envelope: 'AV', regime: 'lifeInsurance', value: 200000 },
]
const run = (settings, extra = {}) => {
  const totals = assetTotals(lines)
  const result = succession({ ...totals, status: settings.status ?? 'single', children: settings.children ?? [], today: TODAY, ...extra })
  return Object.fromEntries(estateRisks({ lines, result, settings, today: TODAY }).map((risk) => [risk.key, risk]))
}

describe('voyants', () => {
  it('liquidité, indivision, concentration, cryptos', () => {
    const risks = run({ children: kids(2) })
    expect(risks.liquidity.level).toBe('alert') // 50 000 € vite vendables pour bien plus de droits
    expect(risks.indivision).toMatchObject({ level: 'alert', values: { count: 2 } })
    expect(risks.concentration.values.name).toBe('Maison')
    expect(risks.concentration.level).toBe('alert')
    expect(risks.crypto.level).toBe('alert')
  })

  it('un seul enfant : pas d’indivision ; accès aux cryptos noté : bon', () => {
    const risks = run({ children: kids(1), checks: { cryptoAccess: { done: true, reviewed: '2026-01-01' } } })
    expect(risks.indivision.level).toBe('ok')
    expect(risks.crypto.level).toBe('ok')
  })

  it('démarches : testament indispensable en PACS, revue tous les 3 ans', () => {
    expect(checkState(undefined, TODAY)).toBe('missing')
    expect(checkState({ done: true, reviewed: '2022-01-01' }, TODAY)).toBe('stale')
    expect(checkState({ done: true, reviewed: '2025-01-01' }, TODAY)).toBe('done')
    const pacs = run({ status: 'pacs', children: kids(1) })
    expect(pacs.steps.values.steps.find((step) => step.key === 'will').level).toBe('alert')
    expect(pacs.steps.values.steps.some((step) => step.key === 'clause')).toBe(true)
    expect(pacs.steps.values.steps.some((step) => step.key === 'cryptoAccess')).toBe(true)
    const married = run({ status: 'married', children: kids(1) }, { spouseAge: 60 })
    expect(married.steps.values.steps.some((step) => step.key === 'lastSurvivor')).toBe(true)
  })
})

describe('règles en discussion', () => {
  it('listées, et appliquées seulement si on le demande', () => {
    expect(proposedRules(TODAY).map((item) => item.key)).toEqual(['insuranceAllowance', 'familyCash'])
    expect(rule('fr.insurance.before70', { date: TODAY }).allowance).toBe(152500)
    expect(rule('fr.insurance.before70', { date: TODAY, proposed: true }).allowance).toBe(100000)
    const beneficiary = { key: 'child-0', kind: 'child', birthYear: 1990 }
    expect(availableAt({ beneficiary, donorBirthYear: 1960, date: TODAY, proposed: true }).familyCash).toBe(50000)
  })

  it('assurance vie : plus de droits avec l’abattement en discussion', () => {
    const base = { estate: 0, insurance: [{ key: 'A', value: 400000, beneficiaries: 'children' }], status: 'single', children: kids(2), today: TODAY }
    expect(succession(base).tax).toBe(19000)
    expect(succession({ ...base, proposed: true }).tax).toBe(2 * (200000 - 100000) * 0.2)
  })
})
