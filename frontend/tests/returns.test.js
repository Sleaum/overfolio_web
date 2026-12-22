import { describe, expect, it } from 'vitest'
import {
  MIN_RETURNS,
  annualize,
  computeReturns,
  monthKeys,
  periodPoints,
  readFlows,
  readWealth,
  positionFlows,
  hasUsageSplit,
  SCOPES,
  xirr,
  yearlyReturns,
} from '../src/lib/returns.js'
import { historyCleanTable, inoutCleanTable } from './fixtures/index.js'

const point = (iso, value) => ({ iso, key: iso.slice(0, 7), value })
const flow = (iso, amount) => ({ iso, amount })

// Fixture history (net) : 30/11/2025 65 000, 31/12/2025 80 000, 31/10/2026 125 000.
// Fixture inout (in - out - impôts) : 31/08/2026 1 200, 30/09/2026 1 300, 31/10/2026 1 200, 10/11/2026 9 000.

describe('readWealth', () => {
  it('prend le patrimoine net de chaque relevé, quel que soit le bouton Brut / Net', () => {
    const { points, current } = readWealth(historyCleanTable())
    expect(points).toEqual([point('2025-11-30', 65000), point('2025-12-31', 80000), point('2026-10-31', 125000)])
    expect(current).toBe(false)
  })

  it("écarte les objectifs et garde le dernier relevé de chaque mois", () => {
    const table = historyCleanTable()
    table.rows.push({ Date: '2039-01-01', Asset: null, Instrument: null, 'Assets Master Currency': 1_000_000, 'Liabilities Master Currency': null })
    table.rows.push({ Date: '2025-12-15', Asset: 'public equity', Instrument: 'MSCI World', 'Assets Master Currency': 1, 'Liabilities Master Currency': null })
    const { points } = readWealth(table)
    expect(points.map((p) => p.iso)).toEqual(['2025-11-30', '2025-12-31', '2026-10-31'])
  })

  it('compte les positions actuelles (mois prochain) à la date des positions', () => {
    const table = historyCleanTable()
    table.projection = { date: '2026-12-01', source_date: '2026-11-14', rows: [] }
    table.rows.push({ Date: '2026-12-01', Asset: 'public equity', Instrument: 'MSCI World', 'Assets Master Currency': 100000, 'Liabilities Master Currency': null })
    table.rows.push({ Date: '2026-12-01', Asset: 'real estate', Instrument: 'Prêt maison', 'Assets Master Currency': null, 'Liabilities Master Currency': -160000 })
    table.rows.push({ Date: '2026-12-01', Asset: 'real estate', Instrument: 'Maison', 'Assets Master Currency': 200000, 'Liabilities Master Currency': null })
    const { points, current, positionsDate } = readWealth(table)
    expect(current).toBe(true)
    expect(positionsDate).toBe('2026-11-14')
    expect(points[points.length - 1]).toEqual(point('2026-11-14', 140000))
  })
})

describe('readFlows', () => {
  it('fait in - out - impôts à chaque ligne, sorties et impôts en valeur absolue', () => {
    expect(readFlows(inoutCleanTable())).toEqual([
      flow('2026-08-31', 1200),
      flow('2026-09-30', 1300),
      flow('2026-10-31', 1200),
      flow('2026-11-10', 9000),
    ])
  })

  it('sans table inout : aucun versement', () => {
    expect(readFlows(null)).toEqual([])
  })
})

describe('periodPoints', () => {
  const points = [point('2025-11-30', 1), point('2025-12-31', 2), point('2026-01-31', 3), point('2026-02-28', 4)]

  it('part du dernier relevé avant le premier mois choisi', () => {
    expect(periodPoints(points, '2026-01', '2026-02').map((p) => p.iso)).toEqual(['2025-12-31', '2026-01-31', '2026-02-28'])
  })

  it('sans relevé avant : part du premier relevé de la période', () => {
    expect(periodPoints(points, '', '2025-12').map((p) => p.iso)).toEqual(['2025-11-30', '2025-12-31'])
  })
})

describe('xirr', () => {
  it('retrouve 10 % par an', () => {
    expect(xirr([flow('2025-01-01', -1000), flow('2026-01-01', 1100)])).toBeCloseTo(0.1, 3)
  })

  it('tient compte du moment des versements', () => {
    // 1 000 placés un an, 1 000 de plus six mois avant la fin, 2 150 à la fin : environ 10 % par an
    const rate = xirr([flow('2025-01-01', -1000), flow('2025-07-02', -1000), flow('2026-01-01', 2150)])
    expect(rate).toBeGreaterThan(0.09)
    expect(rate).toBeLessThan(0.11)
  })

  it('sans flux de signes opposés : pas de taux', () => {
    expect(xirr([flow('2025-01-01', -1000), flow('2026-01-01', -10)])).toBeNull()
  })
})

describe('computeReturns', () => {
  it('sans versement : la performance est la variation du patrimoine', () => {
    const r = computeReturns([point('2026-01-31', 100), point('2026-02-28', 110), point('2026-03-31', 99)], [])
    expect(r.twr).toBeCloseTo(-0.01, 10)
    expect(r.gain).toBeCloseTo(-1, 10)
    expect(r.invested).toBe(100)
    expect(r.steps.map((s) => s.rate)).toEqual([expect.closeTo(0.1, 10), expect.closeTo(-0.1, 10)])
    expect(r.maxDrawdown).toEqual({ depth: expect.closeTo(-0.1, 10), peakIso: '2026-02-28', troughIso: '2026-03-31', recoveredIso: null })
    expect(r.best.key).toBe('2026-02')
    expect(r.worst.key).toBe('2026-03')
    expect(r.positiveShare).toBe(0.5)
  })

  it("un versement n'est pas un gain", () => {
    const r = computeReturns([point('2026-01-31', 1000), point('2026-02-28', 1600)], [flow('2026-02-28', 500)])
    expect(r.netFlows).toBe(500)
    expect(r.invested).toBe(1500)
    expect(r.gain).toBe(100)
    expect(r.gainPct).toBeCloseTo(100 / 1500, 10)
    expect(r.twr).toBeCloseTo(0.1, 10)
  })

  it("mensualité de prêt notée dans in : le capital remboursé n'est pas un gain, les intérêts sont un coût", () => {
    // Mensualité de 1 200 (900 de capital, 300 d'intérêts), payée avec un revenu : la dette baisse de 900
    const r = computeReturns([point('2026-01-31', 100000), point('2026-02-28', 100900)], [flow('2026-02-28', 1200)])
    expect(r.invested).toBe(101200)
    expect(r.gain).toBe(-300)
  })

  it('pondère un versement par le temps passé placé (Dietz modifiée)', () => {
    // 1 000 au départ, 300 versés à mi-chemin, 1 400 à la fin : gain 100 sur 1 000 + 300 / 2
    const r = computeReturns([point('2026-01-01', 1000), point('2026-01-31', 1400)], [flow('2026-01-16', 300)])
    expect(r.twr).toBeCloseTo(100 / 1150, 10)
  })

  it('la performance (TWR) ne dépend pas des versements, le rendement (IRR) si', () => {
    // Marchés : +10 % puis -5 %. A verse 1 000 juste avant la baisse, B ne verse rien.
    const a = computeReturns(
      [point('2025-01-31', 1000), point('2025-07-31', 2100), point('2026-01-31', 1995)],
      [flow('2025-07-31', 1000)],
    )
    const b = computeReturns([point('2025-01-31', 1000), point('2025-07-31', 1100), point('2026-01-31', 1045)], [])
    expect(a.twr).toBeCloseTo(0.045, 10)
    expect(b.twr).toBeCloseTo(0.045, 10)
    expect(a.irr).toBeLessThan(b.irr)
    expect(b.irr).toBeCloseTo(0.045, 2)
  })

  it('aucun taux annuel sur moins d’un an : IRR, performance annuelle et Sharpe', () => {
    const monthly = (count) =>
      Array.from({ length: count + 1 }, (_, i) => point(new Date(Date.UTC(2025, i, 5)).toISOString().slice(0, 10), 1000 * (1 + 0.01 * i + (i % 2 ? 0.02 : 0))))
    const short = computeReturns(monthly(7), [])
    expect([short.twrAnnual, short.irr, short.sharpe, short.fullYear]).toEqual([null, null, null, false])
    expect(short.volatility).not.toBeNull()
    const year = computeReturns(monthly(12), [])
    expect(year.irr).toBeCloseTo(year.twr, 3)
    expect(year.sharpe).toBeCloseTo(year.twrAnnual / year.volatility, 10)
  })

  it('un relevé manquant n’est pas un mois : volatilité, meilleur mois et mois en hausse sans lui, performance avec', () => {
    const rates = [0.02, -0.01, 0.03, 0, -0.02, 0.04, 0.01, 0.05, 0.06, 0.05, 0.07, 0.02, -0.02, 0.01, 0.03, -0.01]
    let value = 1000
    const all = [point('2025-01-05', value), ...rates.map((rate, i) => point(new Date(Date.UTC(2025, i + 1, 5)).toISOString().slice(0, 10), (value *= 1 + rate)))]
    const full = computeReturns(all, [])
    const gap = computeReturns(all.filter((_, i) => i < 8 || i > 11), []) // quatre relevés manquants, après de fortes hausses
    expect(gap.twr).toBeCloseTo(full.twr, 10)
    expect(gap.best.rate).toBeCloseTo(0.04, 10)
    expect(gap.returnsCount).toBe(gap.steps.length - 1)
    const kept = gap.steps.filter((step) => step !== gap.steps[7]).map((step) => step.rate)
    const average = kept.reduce((sum, rate) => sum + rate, 0) / kept.length
    const spread = Math.sqrt(kept.reduce((sum, rate) => sum + (rate - average) ** 2, 0) / (kept.length - 1))
    expect(gap.volatility / (spread * Math.sqrt(12))).toBeCloseTo(1, 1)
  })

  it('des relevés trimestriels réguliers gardent leur volatilité', () => {
    const quarters = Array.from({ length: 9 }, (_, i) => point(new Date(Date.UTC(2024, i * 3, 31)).toISOString().slice(0, 10), 1000 * (i % 2 ? 1.05 : 1)))
    expect(computeReturns(quarters, []).returnsCount).toBe(8)
  })

  it('ignore les versements hors de la période', () => {
    const r = computeReturns([point('2026-01-31', 100), point('2026-02-28', 110)], [flow('2026-01-31', 50), flow('2026-03-15', 70)])
    expect(r.flowsCount).toBe(0)
    expect(r.netFlows).toBe(0)
  })

  it('perte maximale effacée : date du retour au sommet', () => {
    const r = computeReturns(
      [point('2026-01-31', 100), point('2026-02-28', 80), point('2026-03-31', 90), point('2026-04-30', 101)],
      [],
    )
    expect(r.maxDrawdown.depth).toBeCloseTo(-0.2, 10)
    expect(r.maxDrawdown.recoveredIso).toBe('2026-04-30')
  })

  it(`volatilité et Sharpe : seulement à partir de ${MIN_RETURNS} rendements`, () => {
    const months = (count) =>
      Array.from({ length: count + 1 }, (_, i) => {
        const date = new Date(Date.UTC(2025, i + 1, 0)).toISOString().slice(0, 10)
        return point(date, 1000 * (i % 2 ? 1.02 : 1))
      })
    expect(computeReturns(months(MIN_RETURNS - 1), []).volatility).toBeNull()
    const r = computeReturns(months(12), [], { riskFree: 0.02 })
    expect(r.volatility).toBeGreaterThan(0.05)
    expect(r.sharpe).toBeCloseTo((r.twrAnnual - 0.02) / r.volatility, 10)
  })

  it('patrimoine de départ négatif (dettes) : sous-période sautée, signalée', () => {
    const r = computeReturns([point('2026-01-31', -100), point('2026-02-28', 500), point('2026-03-31', 550)], [flow('2026-02-28', 500)])
    expect(r.skipped).toBe(1)
    expect(r.twr).toBeCloseTo(0.1, 10)
  })

  it("moins de deux relevés : rien à calculer", () => {
    expect(computeReturns([point('2026-01-31', 100)], [])).toBeNull()
  })

  it("pas de taux annuel sur moins d'un an", () => {
    const r = computeReturns([point('2026-01-31', 100), point('2026-02-28', 110)], [])
    expect(r.twrAnnual).toBeNull()
    expect(annualize(0.1, 365.25)).toBeCloseTo(0.1, 10)
  })
})

describe('yearlyReturns', () => {
  it("une ligne par année, partielle si l'année n'est pas couverte en entier", () => {
    const steps = [
      { from: '2024-11-30', to: '2024-12-31', fromKey: '2024-11', key: '2024-12', flows: 0, gain: 10, rate: 0.1 },
      { from: '2024-12-31', to: '2025-06-30', fromKey: '2024-12', key: '2025-06', flows: 100, gain: 5, rate: 0.05 },
      { from: '2025-06-30', to: '2025-12-31', fromKey: '2025-06', key: '2025-12', flows: 0, gain: -5, rate: -0.02 },
      { from: '2025-12-31', to: '2026-03-31', fromKey: '2025-12', key: '2026-03', flows: 0, gain: 3, rate: 0.03 },
    ]
    const years = yearlyReturns(steps)
    expect(years.map((y) => [y.year, y.partial])).toEqual([
      ['2024', true],
      ['2025', false],
      ['2026', true],
    ])
    expect(years[1].rate).toBeCloseTo(1.05 * 0.98 - 1, 10)
    expect(years[1].gain).toBe(0)
    expect(years[1].flows).toBe(100)
  })
})

describe('monthKeys', () => {
  it('mois sans trou du premier au dernier relevé', () => {
    expect(monthKeys([point('2025-11-30', 1), point('2026-02-28', 1)])).toEqual(['2025-11', '2025-12', '2026-01', '2026-02'])
  })
})

describe('patrimoine financier et patrimoine d’usage', () => {
  // Relevés fictifs : un ETF, une résidence et son prêt (même enveloppe), un objectif
  const history = {
    name: 'history',
    columns: ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Assets Master Currency', 'Liabilities Master Currency'],
    rows: [
      { Date: '2026-01-31', Asset: 'public equity', 'Sub Asset': 'etf', Instrument: 'IWDA', Envelope: 'PEA', 'Assets Master Currency': 1000 },
      { Date: '2026-01-31', Asset: 'real estate', 'Sub Asset': 'Residence', Instrument: 'Maison', Envelope: 'Maison', 'Assets Master Currency': 5000 },
      { Date: '2026-01-31', Asset: 'real estate', 'Sub Asset': 'euro', Instrument: 'Prêt', Envelope: 'Maison', 'Liabilities Master Currency': -3000 },
      { Date: '2026-01-31', Asset: '', 'Sub Asset': '', Instrument: '', 'Assets Master Currency': 9000 },
      { Date: '2026-02-28', Asset: 'public equity', 'Sub Asset': 'etf', Instrument: 'IWDA', Envelope: 'PEA', 'Assets Master Currency': 1100 },
      { Date: '2026-02-28', Asset: 'real estate', 'Sub Asset': 'Residence', Instrument: 'Maison', Envelope: 'Maison', 'Assets Master Currency': 5000 },
      { Date: '2026-02-28', Asset: 'real estate', 'Sub Asset': 'euro', Instrument: 'Prêt', Envelope: 'Maison', 'Liabilities Master Currency': -2900 },
    ],
  }
  const values = (scope) => readWealth(history, { scope, usageNames: ['Residence'] }).points.map((point) => point.value)

  it('tout, le financier seul, l’usage seul (le prêt suit son bien), objectifs écartés', () => {
    expect(values('all')).toEqual([3000, 3200])
    expect(values('financial')).toEqual([1000, 1100])
    expect(values('usage')).toEqual([2000, 2100])
    expect(readWealth(history).points.map((point) => point.value)).toEqual([3000, 3200])
  })

  it('le choix n’est proposé qu’avec les deux patrimoines dans les relevés', () => {
    expect(hasUsageSplit(history, ['Residence'])).toBe(true)
    const onlyEtf = { ...history, rows: history.rows.filter((row) => row.Asset !== 'real estate') }
    expect(hasUsageSplit(onlyEtf, ['Residence'])).toBe(false)
    expect(SCOPES).toEqual(['all', 'financial', 'usage'])
  })
})

describe('patrimoine financier seul : achats et ventes lus dans les lignes', () => {
  // Relevés fictifs : un ETF dont on achète des parts, un livret sans quantité qui reçoit les versements, une maison
  // (usage) et son prêt, remboursé chaque mois
  const COLUMNS = ['Date', 'Asset', 'Sub Asset', 'Envelope', 'Instrument', 'Quantity', 'Assets Master Currency', 'Liabilities Master Currency']
  const line = (date, asset, sub, envelope, instrument, quantity, assets, debts = '') => ({
    Date: date,
    Asset: asset,
    'Sub Asset': sub,
    Envelope: envelope,
    Instrument: instrument,
    Quantity: quantity,
    'Assets Master Currency': assets,
    'Liabilities Master Currency': debts,
  })
  const history = {
    name: 'history',
    columns: COLUMNS,
    rows: [
      line('2026-01-31', 'public equity', 'etf', 'PEA', 'ETF World', 100, 10000),
      line('2026-01-31', 'fiat', 'euro', 'Livret', 'Livret A', '', 2000),
      line('2026-01-31', 'real estate', 'Residence', 'Maison', 'Maison', '', 200000),
      line('2026-01-31', 'real estate', 'euro', 'Maison', 'Prêt', '', '', -100000),
      // Février : l'ETF prend 10 % (100 € -> 110 €) et on achète 10 parts ; 500 € versés sur le livret ; prêt remboursé
      line('2026-02-28', 'public equity', 'etf', 'PEA', 'ETF World', 110, 12100),
      line('2026-02-28', 'fiat', 'euro', 'Livret', 'Livret A', '', 2500),
      line('2026-02-28', 'real estate', 'Residence', 'Maison', 'Maison', '', 200000),
      line('2026-02-28', 'real estate', 'euro', 'Maison', 'Prêt', '', '', -99000),
      // Mars : l'ETF perd 10 % (110 € -> 99 €), on vend 10 parts ; un nouvel ETF acheté 1 000 €
      line('2026-03-31', 'public equity', 'etf', 'PEA', 'ETF World', 100, 9900),
      line('2026-03-31', 'public equity', 'etf', 'CTO', 'ETF World', 10, 1000),
      line('2026-03-31', 'fiat', 'euro', 'Livret', 'Livret A', '', 2500),
      line('2026-03-31', 'real estate', 'Residence', 'Maison', 'Maison', '', 200000),
      line('2026-03-31', 'real estate', 'euro', 'Maison', 'Prêt', '', '', -98000),
    ],
  }
  const inout = { name: 'inout', columns: ['Date', 'In', 'Out'], rows: [{ Date: '2026-02-05', In: 1500 }, { Date: '2026-03-05', In: 1000 }] }

  it('les parts achetées ou vendues, au cours du relevé, et toute variation d’une ligne sans quantité', () => {
    const wealth = readWealth(history, { scope: 'financial', usageNames: ['real estate › residence'] })
    expect(wealth.points.map((point) => point.value)).toEqual([12000, 14600, 13400])
    // Février : 10 parts à 110 € + 500 € sur le livret ; mars : 10 parts vendues à 99 €, nouvelle ligne de 1 000 €
    expect(wealth.positionFlows).toEqual([
      { iso: '2026-02-28', amount: 1600 },
      { iso: '2026-03-31', amount: 10 },
    ])
  })

  it('la performance du financier est celle du cours, quels que soient tes versements', () => {
    const wealth = readWealth(history, { scope: 'financial', usageNames: ['real estate › residence'] })
    const result = computeReturns(wealth.points, wealth.positionFlows)
    // Février : +1 000 € sur 12 000 € ; mars : -1 210 € sur 14 600 €
    expect(result.steps.map((step) => Math.round(step.gain))).toEqual([1000, -1210])
    expect(result.twr).toBeCloseTo((1 + 1000 / 12000) * (1 - 1210 / 14600) - 1, 10)
    // Avec inout, la même période paraîtrait bien moins bonne (prêt et livret comptés comme versements au financier)
    expect(computeReturns(wealth.points, readFlows(inout)).twr).toBeLessThan(result.twr)
  })

  it('tout le patrimoine garde tes versements ; sans colonne Quantity, rien n’est lu dans les lignes', () => {
    expect(readWealth(history).positionFlows).toBeNull()
    const noQuantity = { ...history, columns: COLUMNS.filter((column) => column !== 'Quantity') }
    expect(readWealth(noQuantity, { scope: 'financial', usageNames: ['real estate › residence'] }).positionFlows).toBeNull()
  })

  it('positionFlows : une ligne vendue entièrement sort à son dernier montant', () => {
    const points = [{ iso: '2026-01-31' }, { iso: '2026-02-28' }]
    const rows = [
      { Date: '2026-01-31', Instrument: 'A', Quantity: 10, Value: 500 },
      { Date: '2026-02-28', Instrument: 'A', Quantity: 0, Value: 0 },
    ]
    const cols = { date: 'Date', value: 'Value', quantity: 'Quantity', labels: ['Instrument'], columns: ['Date', 'Instrument', 'Quantity', 'Value'] }
    expect(positionFlows(rows, points, cols)).toEqual([{ iso: '2026-02-28', amount: -500 }])
  })
})

