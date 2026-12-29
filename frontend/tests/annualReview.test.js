import { describe, expect, it } from 'vitest'
import { annualReview, defaultYear, reviewYears, wealthAt, yearFlows } from '../src/lib/annualReview.js'
import { MENU, PAGE_TABS, menuEntryFor, menuKeyFor } from '../src/lib/charts/index.js'
import { sitePages } from '../src/lib/pdfExport.js'
import { MENU_NAMES } from '../src/i18n/menu.js'
import { readWealth } from '../src/lib/returns.js'

const table = (name, columns, rows, extra = {}) => ({
  name,
  columns,
  rows: rows.map((row) => Object.fromEntries(columns.map((column, i) => [column, row[i]]))),
  ...extra,
})

// Relevés : fin 2024, mi-2025, fin 2025 ; une maison (usage) et son prêt, des actions, un objectif (pas un relevé)
const COLS = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Assets Master Currency', 'Liabilities Master Currency']
const history = () =>
  table('history', COLS, [
    ['2024-12-31', 'real estate', 'Residence', 'Maison', 200000, 0],
    ['2024-12-31', 'real estate', 'Residence', 'Prêt', 0, -150000],
    ['2024-12-31', 'public equity', 'ETF', 'MSCI World', 50000, 0],
    ['2025-06-30', 'real estate', 'Residence', 'Maison', 200000, 0],
    ['2025-06-30', 'real estate', 'Residence', 'Prêt', 0, -145000],
    ['2025-06-30', 'public equity', 'ETF', 'MSCI World', 52000, 0],
    ['2025-12-31', 'real estate', 'Residence', 'Maison', 200000, 0],
    ['2025-12-31', 'real estate', 'Residence', 'Prêt', 0, -140000],
    ['2025-12-31', 'public equity', 'ETF', 'MSCI World', 66000, 0],
    ['2025-12-31', '', '', '', 999999, 0], // objectif : pas une position
  ])
const inout = () =>
  table('inout', ['Date', 'In', 'Out', 'Tax'], [
    ['2024-12-31', 1000, 0, 0], // le jour du départ : pas dans l'année
    ['2025-03-15', 6000, 0, 0],
    ['2025-09-15', 2000, -500, -300],
  ])

describe('années du bilan', () => {
  it('liste les années qui ont un relevé, et propose la dernière année terminée qui a un départ', () => {
    const { points } = readWealth(history())
    const years = reviewYears(points)
    expect(years).toEqual(['2025', '2024'])
    expect(defaultYear(years, points, '2026-01-15')).toBe('2025')
    // 2024 n'a pas de relevé avant le 1er janvier 2024 : pas proposée
    expect(defaultYear(['2024'], points, '2026-01-15')).toBe('2024')
  })
})

describe('bilan de 2025', () => {
  const review = annualReview(history(), inout(), '2025', ['Residence'])

  it('va du dernier relevé de 2024 au dernier de 2025, en net', () => {
    expect(review.start).toMatchObject({ iso: '2024-12-31', value: 100000 })
    expect(review.end).toMatchObject({ iso: '2025-12-31', value: 126000 })
    expect(review.complete).toBe(true)
    expect(review.change).toBe(26000)
  })

  it('donne le brut et le financier (sans la résidence et son prêt), objectif écarté', () => {
    expect(review.wealth.start).toEqual({ gross: 250000, net: 100000, financial: 50000 })
    expect(review.wealth.end).toEqual({ gross: 266000, net: 126000, financial: 66000 })
  })

  it('sépare versements, retraits et impôts de l’année, et en déduit le gain', () => {
    expect(review.flows).toEqual({ inflows: 8000, outflows: 500, taxes: 300, count: 2 })
    expect(review.gain).toBe(26000 - 8000 + 500 + 300)
    expect(review.steps.map((step) => [step.key, step.amount])).toEqual([
      ['in', 8000],
      ['out', -500],
      ['tax', -300],
      ['gain', 18800],
      ['change', 26000],
    ])
    expect(review.steps.at(-2).to).toBe(26000)
  })

  it('calcule la performance de l’année comme Performance', () => {
    expect(review.returns.start.iso).toBe('2024-12-31')
    expect(review.returns.twr).toBeGreaterThan(0)
    expect(review.returns.irr).not.toBeNull()
  })
})

describe('cas limites', () => {
  it('sans inout : pas de versements séparés, toute la variation est dans le pont', () => {
    const review = annualReview(history(), null, '2025')
    expect(review.flowsKnown).toBe(false)
    expect(review.steps).toEqual([{ key: 'change', amount: 26000, from: 0, to: 26000 }])
  })

  it('sans relevé avant le 1er janvier : pas de bilan', () => {
    expect(annualReview(history(), inout(), '2024')).toBeNull()
  })

  it('année en cours : l’arrivée est la position actuelle, à sa date', () => {
    const h = history()
    h.rows.push(
      { Date: '2026-02-01', Asset: 'public equity', 'Sub Asset': 'ETF', Instrument: 'MSCI World', 'Assets Master Currency': 70000, 'Liabilities Master Currency': 0 },
    )
    h.projection = { date: '2026-02-01', source_date: '2026-01-20', rows: 1 }
    const review = annualReview(h, null, '2026')
    expect(review.end.iso).toBe('2026-01-20')
    expect(review.complete).toBe(false)
    expect(wealthAt(h, '2026-01-20').gross).toBe(70000)
  })

  it('compte les flux de inout sur la période seulement', () => {
    expect(yearFlows(inout(), '2025-06-30', '2025-12-31')).toEqual({ inflows: 2000, outflows: 500, taxes: 300, count: 1 })
    expect(yearFlows(null, '', '')).toBeNull()
  })
})

describe('Annual review dans Charts', () => {
  it('a son entrée de menu (nom anglais) après Performance, et sa page dans le PDF', () => {
    expect(MENU.map((item) => item.key)).not.toContain('annual-review')
    expect(PAGE_TABS[0].map((tab) => tab.key)).toEqual(['month-review', 'annual-review', 'taxes', 'performance', 'volatility'])
    expect(PAGE_TABS[0][1].title).toBe(MENU_NAMES.annualReview)
    expect(menuKeyFor({ path: '/charts/annual-review' })).toBe('annual-review')
    expect(menuEntryFor('annual-review')).toBe('performance')
    expect(menuEntryFor('envelopes')).toBe('strategy')
    expect(sitePages()).toContain('/charts/annual-review')
  })
})
