import { describe, expect, it } from 'vitest'
import { CLASSES } from '../src/lib/models.js'
import { monthsBetween, projectPath } from '../src/lib/projection.js'
import { OTHER, TOLERANCE, categories, categoryLabel, classOfRow, currentAmounts, financialShares, formatPoints, projectTotals, targetAmounts, targetSum, usageGoal, wealthSides, yearFlows } from '../src/lib/target.js'
import { portfolioCleanTable } from './fixtures/index.js'

describe('targetSum', () => {
  it('additionne les pourcentages, en ignorant ce qui n’est pas un nombre', () => {
    expect(targetSum({ a: 60, b: '30', c: 'x' })).toBe(90)
    expect(targetSum(null)).toBe(0)
  })
})

describe('classOfRow', () => {
  it.each([
    ['public equity', '', 'equity'],
    ['Actions', '', 'equity'],
    ['bonds', '', 'bondsMid'],
    ['Obligations', '', 'bondsMid'],
    ['fiat', '', 'cash'],
    ['commodity', 'Gold', 'gold'],
    ['commodity', 'or', 'gold'],
    ['commodity', 'oil', 'commodities'],
    ['gold', '', 'gold'],
    ['real estate', '', 'realEstate'],
    ['managed futures', '', 'trend'],
    ['crypto', '', 'crypto'],
    ['Bitcoin', '', 'crypto'],
    ['private equity', '', 'privateEquity'],
    ['exotic', '', OTHER],
  ])('%j (%j) -> %j', (type, sub, expected) => {
    expect(classOfRow(type, sub)).toBe(expected)
  })
})

describe('currentAmounts', () => {
  it('base types, en brut : chaque type de la feuille, en minuscules', () => {
    const current = currentAmounts(portfolioCleanTable(), 'types', 'gross')
    expect(current.amounts).toEqual({
      'public equity': 75000,
      fiat: 10000,
      'real estate': 200000,
      crypto: 5000,
      commodity: 5000,
      depreciating: 8000,
    })
    expect(current.total).toBe(303000)
    expect(current.names['public equity']).toBe('public equity')
  })

  it('base types, en net : les dettes sont retirées, un type négatif compte pour 0', () => {
    const current = currentAmounts(portfolioCleanTable(), 'types', 'net')
    expect(current.amounts['real estate']).toBe(50000)
    expect(current.amounts.depreciating).toBe(0)
    expect(current.total).toBe(145000)
  })

  it('base classes : les types sont rangés dans les classes des modèles, commodity selon son sous-type', () => {
    const current = currentAmounts(portfolioCleanTable(), 'classes', 'gross')
    expect(current.amounts).toEqual({ equity: 75000, cash: 10000, realEstate: 200000, crypto: 5000, other: 8000, gold: 4000, commodities: 1000 })
    expect(current.total).toBe(303000)
  })

  it('renvoie null sans table, sans colonnes utiles ou sans rien de positif', () => {
    expect(currentAmounts(null, 'types')).toBeNull()
    expect(currentAmounts({ columns: ['Asset'], rows: [] }, 'types')).toBeNull()
    expect(currentAmounts({ columns: ['Asset', 'Assets Master Currency'], rows: [{ Asset: 'fiat', 'Assets Master Currency': 0 }] }, 'types')).toBeNull()
  })

})

describe('categories', () => {
  it('base classes : les classes des modèles, puis « autres »', () => {
    expect(categories('classes')).toEqual([...Object.keys(CLASSES), OTHER])
  })

  it('base types : les types habituels (sans depreciating), puis ceux de la feuille qui manquent', () => {
    const list = categories('types', ['public equity', 'wine'])
    expect(list).not.toContain('depreciating')
    expect(list.filter((key) => key === 'public equity')).toHaveLength(1)
    expect(list.at(-1)).toBe('wine')
  })
})

describe('montants cibles à la date visée', () => {
  const amounts = { equity: 60000, bonds: 40000 }
  const target = { equity: 50, bonds: 30, gold: 20 }

  it('somme finale = aujourd’hui + versements jusqu’à l’année visée, puis cible % × somme finale', () => {
    const result = targetAmounts({ amounts, target, monthly: 500, fromYear: 2026, toYear: 2030 })
    expect(result.added).toBe(500 * 12 * 4)
    expect(result.finalTotal).toBe(124000)
    expect(result.rows.equity).toEqual({ today: 60000, wanted: 62000, diff: 2000 })
    expect(result.rows.bonds.diff).toBeCloseTo(37200 - 40000) // à vendre
    expect(result.rows.gold).toEqual({ today: 0, wanted: 24800, diff: 24800 })
    // Tout ce qu'il faut investir ou vendre s'équilibre avec les versements
    const sum = Object.values(result.rows).reduce((s, row) => s + row.diff, 0)
    expect(sum).toBeCloseTo(result.added)
  })

  it('sans versement (ou l’année en cours) : la somme finale est le total d’aujourd’hui', () => {
    const result = targetAmounts({ amounts, target, monthly: 0, fromYear: 2026, toYear: 2030 })
    expect(result.finalTotal).toBe(100000)
    expect(targetAmounts({ amounts, target, monthly: 500, fromYear: 2026, toYear: 2026 }).added).toBe(0)
  })

})

describe('intérêt composé moyen', () => {
  it('chaque mois : un douzième du rendement composé, puis le versement, qui travaille dès le mois suivant', () => {
    const path = projectTotals({ today: 1000, monthly: 100, rate: 10, fromYear: 2026, toYear: 2028 })
    expect(path.map((p) => p.year)).toEqual([2026, 2027, 2028])
    // Versements de l'année, chacun avec le rendement des mois qui lui restent
    const g = 1.1 ** (1 / 12)
    const paid = Array.from({ length: 12 }, (_, m) => 100 * g ** (11 - m)).reduce((s, v) => s + v, 0)
    expect(path[1].total).toBeCloseTo(1000 * 1.1 + paid)
    expect(path[2].total).toBeCloseTo((1000 * 1.1 + paid) * 1.1 + paid)
    const last = path[2]
    expect(last.contributions).toBe(2400)
    expect(last.total).toBeCloseTo(1000 + last.contributions + last.interest)
  })

  it('même somme que Projection > Scenarios, de la date des positions à celle de l’objectif', () => {
    for (const [start, end] of [['2026-12-18', '2040-12-31'], ['2026-07-15', '2040-06-01'], ['2026-11-30', '2027-01-01']]) {
      const args = { monthly: 1500, rate: 6, fromYear: 2026, toYear: Number(end.slice(0, 4)), start, end }
      const scenario = projectPath(() => 0.06, { start: 120000, contribution: 1500, months: monthsBetween(start, end) })
      const path = projectTotals({ today: 120000, ...args })
      expect(path.at(-1).total).toBeCloseTo(scenario.final, 4)
      expect(path.at(-1).contributions).toBeCloseTo(1500 * monthsBetween(start, end), 6)
    }
  })

  it('la première ligne compte les mois qui restent cette année ; la dernière s’arrête au mois de l’objectif', () => {
    const args = { today: 0, monthly: 100, rate: 0, fromYear: 2026 }
    const path = projectTotals({ ...args, toYear: 2029, start: '2026-09-10', end: '2029-03-01' })
    expect(path.map((p) => [p.year, Math.round(p.contributions)])).toEqual([[2026, 0], [2027, 1500], [2028, 2700], [2029, 3000]])
    // Objectif dans l'année, ou déjà passé
    expect(projectTotals({ ...args, toYear: 2026, start: '2026-09-10', end: '2026-12-31' }).map((p) => [p.year, Math.round(p.total)])).toEqual([[2026, 0], [2026, 300]])
    expect(projectTotals({ ...args, toYear: 2026, start: '2026-09-10', end: '2026-03-01' })).toHaveLength(1)
    // Retrait dès cette année : seulement les mois qui restent
    const out = projectTotals({ today: 10000, withdrawal: 1200, withdrawalStart: 2026, withdrawalGrowth: 0, fromYear: 2026, toYear: 2027, start: '2026-09-10', end: '2027-12-31' })
    expect(out.at(-1).withdrawals).toBeCloseTo(1500)
  })

  it('sans taux : pas d’intérêts', () => {
    const path = projectTotals({ today: 1000, monthly: 100, rate: 0, fromYear: 2026, toYear: 2030 })
    expect(path.at(-1)).toMatchObject({ total: 1000 + 4 * 1200, interest: 0 })
  })

  it('montant visé et projection ont la même somme finale', () => {
    const amounts = { equity: 60000, bonds: 40000 }
    const target = { equity: 70, bonds: 30 }
    const args = { amounts, target, monthly: 500, rate: 5, fromYear: 2026, toYear: 2035 }
    const result = targetAmounts(args)
    expect(result.finalTotal).toBeCloseTo(result.path.at(-1).total)
    expect(Object.values(result.rows).reduce((s, row) => s + row.diff, 0)).toBeCloseTo(result.added + result.interest)
    expect(result.interest).toBeGreaterThan(0)
  })
})

describe('fin des versements et retraits', () => {
  const base = { monthly: 100, fromYear: 2026 }

  it('versements jusqu’à l’année de fin incluse, puis plus rien', () => {
    expect(yearFlows({ ...base, monthlyEnd: 2028 }, 2028).contribution).toBe(1200)
    expect(yearFlows({ ...base, monthlyEnd: 2028 }, 2029).contribution).toBe(0)
    expect(yearFlows(base, 2050).contribution).toBe(1200) // sans fin
    expect(yearFlows({ ...base, monthly: -100 }, 2030)).toMatchObject({ contribution: 0, drain: 1200 }) // négatif : un retrait
  })

  it('retrait à partir de son année, +3 % par an par défaut', () => {
    const flows = { ...base, withdrawal: 10000, withdrawalStart: 2030 }
    expect(yearFlows(flows, 2029).withdrawal).toBe(0)
    expect(yearFlows(flows, 2030).withdrawal).toBe(10000)
    expect(yearFlows(flows, 2032).withdrawal).toBeCloseTo(10000 * 1.03 ** 2)
    expect(yearFlows({ ...flows, withdrawalGrowth: 0 }, 2032).withdrawal).toBe(10000)
    // Début vide : l'année prochaine
    expect(yearFlows({ ...base, withdrawal: 500 }, 2027).withdrawal).toBe(500)
  })

  it('projection : rendement, puis retrait, puis versements ; total = aujourd’hui + versements − retraits + intérêts', () => {
    const path = projectTotals({ today: 100000, monthly: 1000, monthlyEnd: 2027, rate: 5, withdrawal: 6000, withdrawalStart: 2028, fromYear: 2026, toYear: 2029 })
    // Un an de flux mensuels, chacun avec le rendement des mois qui lui restent
    const g = 1.05 ** (1 / 12)
    const year = (monthly) => Array.from({ length: 12 }, (_, m) => monthly * g ** (11 - m)).reduce((s, v) => s + v, 0)
    expect(path[1].total).toBeCloseTo(100000 * 1.05 + year(1000))
    expect(path[2].total).toBeCloseTo(path[1].total * 1.05 - year(500)) // plus de versements, premier retrait
    expect(path[3].total).toBeCloseTo(path[2].total * 1.05 - year(500 * 1.03))
    const last = path.at(-1)
    expect(last.total).toBeCloseTo(100000 + last.contributions - last.withdrawals + last.interest)
  })

  it('un retrait ne fait jamais passer le total sous zéro', () => {
    const path = projectTotals({ today: 1000, monthly: 0, withdrawal: 5000, withdrawalStart: 2027, fromYear: 2026, toYear: 2028 })
    expect(path.at(-1).total).toBe(0)
    expect(path.at(-1).withdrawals).toBe(1000)
  })

  it('montant visé : les retraits sont pris en compte', () => {
    const args = { amounts: { equity: 60000, bonds: 40000 }, target: { equity: 70, bonds: 30 }, monthly: 500, monthlyEnd: 2030, rate: 4, withdrawal: 3000, withdrawalStart: 2029, fromYear: 2026, toYear: 2035 }
    const result = targetAmounts(args)
    expect(Object.values(result.rows).reduce((s, row) => s + row.diff, 0)).toBeCloseTo(result.added - result.withdrawn + result.interest)
  })
})

describe('categoryLabel et formatPoints', () => {
  it('nomme une catégorie comme Target', () => {
    expect(categoryLabel('public equity', 'types', { 'public equity': 'public equity' })).toBe('Public equity')
    expect(categoryLabel(OTHER, 'classes')).toBe('Autres (crypto, objets…)')
  })

  it('écrit les écarts en points avec le vrai signe moins', () => {
    expect(formatPoints(8)).toBe('+8 pts')
    expect(formatPoints(-2.54)).toBe('−2,5 pts')
    expect(formatPoints(0.01)).toBe('0 pts')
  })
})

describe('wealthSides : financier, usage et total', () => {
  it('aujourd’hui et à l’année visée, l’usage gardé à sa valeur d’aujourd’hui', () => {
    expect(wealthSides({ financialToday: 100000, financialTarget: 900000, usage: 40000 })).toEqual({
      today: { financial: 100000, usage: 40000, total: 140000 },
      target: { financial: 900000, usage: 40000, total: 940000 },
    })
  })

  it('usage négatif en net (prêt plus gros que le bien) ; pas de somme finale : pas de cible', () => {
    expect(wealthSides({ financialToday: 50000, usage: -5000 })).toEqual({ today: { financial: 50000, usage: -5000, total: 45000 }, target: null })
  })
})

describe('patrimoine d’usage visé', () => {
  it('montants en monnaie d’aujourd’hui, puis ajustés de l’inflation à l’année cible', () => {
    const goal = usageGoal({ amounts: { 'real estate': 200000, depreciating: 20000 }, targets: { 'real estate': 300000 }, inflation: 2, fromYear: 2026, toYear: 2036 })
    expect(goal.year).toBe(2036)
    expect(goal.factor).toBeCloseTo(1.02 ** 10, 10)
    expect(goal.rows['real estate']).toMatchObject({ today: 200000, wanted: 300000, set: true, diff: 100000 })
    expect(goal.rows['real estate'].inflated).toBeCloseTo(300000 * 1.02 ** 10, 4)
    // Sans montant saisi : celui d'aujourd'hui, ajusté lui aussi
    expect(goal.rows.depreciating).toMatchObject({ wanted: 20000, set: false, diff: 0 })
    expect(goal).toMatchObject({ today: 220000, wanted: 320000 })
    expect(goal.inflated).toBeCloseTo(320000 * 1.02 ** 10, 4)
  })

  it('sans inflation ni montant : la valeur d’aujourd’hui ; wealthSides prend le montant ajusté', () => {
    const goal = usageGoal({ amounts: { 'real estate': 50000 }, fromYear: 2026, toYear: 2060 })
    expect(goal).toMatchObject({ factor: 1, wanted: 50000, inflated: 50000 })
    expect(wealthSides({ financialToday: 100000, financialTarget: 900000, usage: 40000, usageTarget: 300000 }).target).toEqual({ financial: 900000, usage: 300000, total: 1200000 })
  })
})

describe('financialShares', () => {
  const target = { basis: 'types', types: { fiat: 50, depreciating: 50 }, classes: { cash: 100 } }

  it('écarte depreciating quand il n’est pas détenu en financier', () => {
    expect(financialShares(target, { fiat: 10 })).toEqual({ fiat: 50 })
    expect(financialShares(target, { depreciating: 10 })).toEqual({ fiat: 50, depreciating: 50 })
    expect(financialShares({ ...target, basis: 'classes' })).toEqual({ cash: 100 })
  })
})
