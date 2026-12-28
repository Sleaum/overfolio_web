import { afterEach, describe, expect, it } from 'vitest'
import { netSplit, periodReview, yearFlows } from '../src/lib/annualReview.js'
import inoutChart from '../src/lib/charts/inout.js'
import { splitText, usageFlowTest } from '../src/lib/flowWealth.js'
import { flowSummary } from '../src/lib/flowSummary.js'
import { inoutScope } from '../src/lib/inoutScope.js'
import { computeReturns, readFlows, scopeFlows } from '../src/lib/returns.js'
import { averageContribution } from '../src/lib/simulation.js'

const table = (rows, columns = ['Date', 'In', 'Out', 'Wealth']) => ({
  name: 'inout',
  columns,
  rows: rows.map(([Date, In, Wealth, Out = 0]) => ({ Date, In, Out, Wealth })),
})
const inout = table([
  ['2026-02-05', 300, 'financier'],
  ['2026-02-06', 900, 'usage'],
  ['2026-03-05', 200, ''],
  ['2026-03-06', 900, ' Usage '],
])

describe('usageFlowTest', () => {
  it('reconnaît les libellés, une case vide ou inconnue est financière', () => {
    const isUsage = usageFlowTest(inout)
    expect(inout.rows.map(isUsage)).toEqual([false, true, false, true])
    for (const value of ['Patrimoine d’usage', "patrimoine d'usage", 'personal use', 'Perso', 'personnel']) expect(isUsage({ Wealth: value })).toBe(true)
    for (const value of ['Financial', 'autre', null, 'personne']) expect(isUsage({ Wealth: value })).toBe(false)
  })

  it('null sans colonne, sans table ou sans aucune case reconnue', () => {
    expect(usageFlowTest(null)).toBeNull()
    expect(usageFlowTest(table([['2026-02-05', 300, 'usage']], ['Date', 'In', 'Out']))).toBeNull()
    expect(usageFlowTest(table([['2026-02-05', 300, ''], ['2026-03-05', 300, 'autre']]))).toBeNull()
  })
})

describe('scopeFlows', () => {
  const positionFlows = [
    { iso: '2026-01-31', amount: 50 },
    { iso: '2026-02-28', amount: 777 },
  ]

  it('les lignes de chaque patrimoine ; avant la première ligne de inout, history pour le financier', () => {
    expect(scopeFlows('financial', { positionFlows }, inout)).toEqual({
      source: 'inout',
      flows: [
        { iso: '2026-01-31', amount: 50 },
        { iso: '2026-02-05', amount: 300 },
        { iso: '2026-03-05', amount: 200 },
      ],
    })
    const usage = scopeFlows('usage', { positionFlows }, inout)
    expect(usage.source).toBe('inout')
    expect(usage.flows.map((flow) => flow.amount)).toEqual([900, 900])
  })

  it('sans la colonne, comme avant', () => {
    const plain = { ...inout, columns: ['Date', 'In', 'Out'] }
    expect(scopeFlows('financial', { positionFlows }, plain)).toEqual({ flows: positionFlows, source: 'positions' })
    expect(scopeFlows('financial', { positionFlows: null }, plain)).toEqual({ flows: readFlows(plain), source: 'all' })
    expect(scopeFlows('usage', { positionFlows }, plain)).toEqual({ flows: [], source: 'none' })
    expect(scopeFlows('financial', { positionFlows }, null).source).toBe('positions')
  })

  it('usage : le capital remboursé n’est plus un gain, les intérêts sont un coût', () => {
    // 900 versés par mois, 800 de capital remboursé
    const points = [
      { iso: '2026-01-31', key: '2026-01', value: 50000 },
      { iso: '2026-02-28', key: '2026-02', value: 50800 },
      { iso: '2026-03-31', key: '2026-03', value: 51600 },
    ]
    expect(computeReturns(points, []).gain).toBe(1600)
    expect(computeReturns(points, scopeFlows('usage', { positionFlows: null }, inout).flows).gain).toBe(-200)
  })
})

describe('averageContribution avec la colonne', () => {
  it('ne garde que le financier, sans changer le nombre de mois', () => {
    expect(averageContribution(inout, '2026-04-10')).toBeCloseTo(500 / 2)
    const usageFirst = table([['2026-01-05', 900, 'usage'], ['2026-03-05', 600, 'financier']])
    expect(averageContribution(usageFirst, '2026-04-10')).toBeCloseTo(600 / 3)
  })

  it('que de l’usage : zéro ; colonne sans réponse : toutes les lignes', () => {
    expect(averageContribution(table([['2026-03-05', 900, 'usage']]), '2026-04-10')).toBe(0)
    expect(averageContribution(table([['2026-03-05', 900, '']]), '2026-04-10')).toBe(900)
  })
})

describe('Entrées, sorties et impôts : un seul patrimoine', () => {
  afterEach(() => (inoutScope.value = 'all'))
  const totals = (source) => {
    const model = inoutChart.build(source)
    return { toggle: model.toggle, months: model.table.rows.length, total: model.table.rows.at(-1)[1].replace(/\s/g, ' ') }
  }

  it('ne garde que les lignes choisies, sur les mêmes mois', () => {
    expect(totals(inout)).toEqual({ toggle: true, months: 3, total: '2 300 €' })
    inoutScope.value = 'financial'
    expect(totals(inout)).toEqual({ toggle: true, months: 3, total: '500 €' })
    inoutScope.value = 'usage'
    expect(totals(inout)).toEqual({ toggle: true, months: 3, total: '1 800 €' })
  })

  it('aucune ligne pour ce patrimoine : le graphique reste affiché, pour pouvoir changer', () => {
    inoutScope.value = 'usage'
    const model = inoutChart.build(table([['2026-02-05', 300, 'financier']]))
    expect(model.empty).toBeUndefined()
    expect(model.toggle).toBe(true)
  })

  it('sans la colonne : tout, sans choix', () => {
    inoutScope.value = 'usage'
    expect(totals({ ...inout, columns: ['Date', 'In', 'Out'] })).toEqual({ toggle: false, months: 3, total: '2 300 €' })
  })
})

describe('part de chaque patrimoine', () => {
  const rows = [['2026-02-05', 300, 'financier'], ['2026-02-06', 900, 'usage'], ['2026-02-07', 0, '', -50]]
  const history = {
    name: 'history',
    columns: ['Date', 'Asset', 'Instrument', 'Assets Master Currency'],
    rows: [
      { Date: '2026-01-31', Asset: 'fiat', Instrument: 'Livret', 'Assets Master Currency': 1000 },
      { Date: '2026-02-28', Asset: 'fiat', Instrument: 'Livret', 'Assets Master Currency': 2200 },
    ],
  }
  const points = [{ iso: '2026-01-31', key: '2026-01', value: 1000 }, { iso: '2026-02-28', key: '2026-02', value: 2200 }]

  it('dans les sommes, les barres du pont et les chiffres clés de Flow', () => {
    const flows = yearFlows(table(rows), '2026-01-31', '2026-02-28')
    expect(flows).toMatchObject({ inflows: 1200, outflows: 50, split: { financial: { inflows: 300, outflows: 50 }, usage: { inflows: 900, outflows: 0 } } })
    expect(netSplit(flows)).toEqual({ financial: 250, usage: 900 })
    const steps = periodReview(history, table(rows), points).steps
    expect(steps.find((step) => step.key === 'in').split).toEqual({ financial: 300, usage: 900 })
    expect(steps.find((step) => step.key === 'gain').split).toBeUndefined()
    expect(flowSummary(history, table(rows)).split).toEqual({ financial: 250, usage: 900 })
  })

  it('rien sans la colonne ; une part nulle n’est pas écrite', () => {
    const plain = table(rows, ['Date', 'In', 'Out'])
    expect(netSplit(yearFlows(plain, '2026-01-31', '2026-02-28'))).toBeNull()
    expect(flowSummary(history, plain).split).toBeNull()
    expect(flowSummary(history, null).split).toBeNull()
    expect(splitText(null)).toBe('')
    expect(splitText({ financial: 300, usage: 0 }).replace(/\s/g, ' ')).toBe('financier +300 €')
    expect(splitText({ financial: -50, usage: 900 })).toContain(' · usage')
  })
})
