// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import KeyFigures from '../src/components/KeyFigures.vue'
import { i18n } from '../src/i18n/index.js'
import { amountTable } from '../src/lib/amounts.js'
import { envelopeFigures } from '../src/lib/charts/envelopes.js'
import { volatilityFigures } from '../src/lib/charts/volatility.js'
import { buildStrategy } from '../src/lib/strategy.js'

// Lignes écrites en tableaux, rendues comme l'API : un objet par ligne, clé = colonne
const table = (columns, rows) => ({
  name: 'portfolio',
  columns,
  rows: rows.map((row) => Object.fromEntries(columns.map((column, i) => [column, row[i]]))),
})

describe('chiffres clés d’Envelopes', () => {
  const portfolio = table(
    ['Asset', 'Envelope', 'Instrument', 'Assets Master Currency'],
    [
      ['public equity', 'PEA', 'MSCI World', 30000],
      ['public equity', 'CTO', 'Apple', 10000],
      ['fiat', 'Livret A', 'Livret A', 20000],
      ['real estate', '', 'Maison', 140000],
    ],
  )
  const history = table(
    ['Date', 'Asset', 'Envelope', 'Assets Master Currency'],
    [
      ['2025-11-30', 'public equity', 'PEA', 20000],
      ['2025-11-30', 'public equity', 'CTO', 8000],
      ['2026-05-31', 'public equity', 'PEA', 25000],
      ['2026-11-30', 'public equity', 'PEA', 30000],
      ['2026-11-30', 'public equity', 'CTO', 10000],
    ],
  )

  it('totalise les enveloppes de placement, leur part du patrimoine et la plus grosse', () => {
    const f = envelopeFigures(portfolio, history)
    expect(f.total).toBe(40000)
    expect(f.share).toBeCloseTo(40000 / 200000)
    expect(f.count).toBe(2)
    expect(f.names).toEqual(['PEA', 'CTO'])
    expect(f.biggest).toMatchObject({ name: 'PEA', total: 30000, share: 0.75 })
  })

  it('compare le total à celui de 12 mois plus tôt, versements compris', () => {
    const { year } = envelopeFigures(portfolio, history)
    expect(year).toMatchObject({ change: 12000, fromIso: '2025-11-30' })
    expect(year.pct).toBeCloseTo(40000 / 28000 - 1)
    expect(envelopeFigures(portfolio, null).year).toBeNull()
  })

  it('suit le bouton Brut / Net comme les graphiques', () => {
    const withLoan = table(
      ['Asset', 'Envelope', 'Assets Master Currency', 'Liabilities Master Currency'],
      [['public equity', 'PEA', 30000, 0], ['public equity', 'PEA', 0, -5000]],
    )
    expect(envelopeFigures(amountTable(withLoan, 'gross')).total).toBe(30000)
    expect(envelopeFigures(amountTable(withLoan, 'net')).total).toBe(25000)
  })

  it('rien sans enveloppe de placement', () => {
    expect(envelopeFigures(table(['Asset', 'Envelope', 'Assets Master Currency'], [['fiat', 'Livret A', 100]]))).toBeNull()
  })
})

describe('chiffres clés de Volatility', () => {
  it('donnent la variation pondérée, la plus forte hausse et la plus forte baisse de chaque période', () => {
    const history = table(
      ['Date', 'Asset', 'Instrument', 'Quantity', 'Assets Master Currency'],
      [
        ['2026-10-30', 'public equity', 'A', 10, 1000],
        ['2026-10-30', 'public equity', 'B', 10, 1000],
        ['2026-11-30', 'public equity', 'A', 10, 1100],
        ['2026-11-30', 'public equity', 'B', 10, 900],
      ],
    )
    const [month] = volatilityFigures(history, [1, 120])
    expect(month).toMatchObject({ months: 1, count: 2 })
    expect(month.best.name).toBe('A')
    expect(month.worst.name).toBe('B')
    expect(month.weighted).toBeCloseTo((10 * 1100 - 10 * 900) / 2000)
    // 10 ans : pas de point de départ, la période est laissée de côté
    expect(volatilityFigures(history, [120])).toEqual([])
  })
})

describe('chiffres clés de Strategy', () => {
  it('comptent les actions, les lignes, le premier pays et le premier secteur', () => {
    const portfolio = table(
      ['Asset', 'Envelope', 'Instrument', 'Area', 'Sector', 'Assets Master Currency'],
      [
        ['public equity', 'CTO', 'Apple', 'USA', 'Technology', 6000],
        ['public equity', 'CTO', 'LVMH', 'France', 'Luxury', 3000],
        ['public equity', 'CTO', 'World ETF', 'World', '', 1000],
      ],
    )
    const { figures } = buildStrategy(portfolio, null, 'all', [])
    expect(figures.total).toBe(10000)
    expect(figures.lines).toBe(3)
    expect(figures.country.share).toBeCloseTo(0.6)
    expect(figures.unplacedShare).toBeCloseTo(0.1)
    expect(figures.sector.share).toBeCloseTo(0.6)
  })
})

describe('composant KeyFigures', () => {
  it('montre une case par chiffre, en rouge un chiffre négatif, et rien sans chiffre', () => {
    const items = [
      { key: 'a', label: 'A', value: '+1 %', hint: 'aide' },
      { key: 'b', label: 'B', value: '−2 %', negative: true },
    ]
    const wrapper = mount(KeyFigures, { props: { title: 'Chiffres', items, titleId: 'x', testid: 'kf' }, global: { plugins: [i18n] } })
    expect(wrapper.findAll('dl > div')).toHaveLength(2)
    expect(wrapper.find('[data-testid="kf-b"] dd').classes()).toContain('text-danger')
    const empty = mount(KeyFigures, { props: { title: 'Chiffres', items: [], titleId: 'x' }, global: { plugins: [i18n] } })
    expect(empty.find('section').exists()).toBe(false)
  })
})
