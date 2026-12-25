import { describe, expect, it } from 'vitest'
import { MENU_NAMES } from '../src/i18n/menu.js'
import { MENU, PAGE_TABS, menuEntryFor, menuKeyFor } from '../src/lib/charts/index.js'
import { defaultMonth, monthReview, reviewMonths } from '../src/lib/monthReview.js'
import { sitePages } from '../src/lib/pdfExport.js'
import { readWealth } from '../src/lib/returns.js'

const table = (name, columns, rows, extra = {}) => ({
  name,
  columns,
  rows: rows.map((row) => Object.fromEntries(columns.map((column, i) => [column, row[i]]))),
  ...extra,
})

// Trois relevés inventés : une maison (usage) et son prêt, deux ETF (l'un dans deux enveloppes), une action, un livret
const COLS = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Ticker', 'Envelope', 'Quantity', 'Assets Master Currency', 'Liabilities Master Currency']
const record = (date, { world, em, stock, cash, loan }) => [
  [date, 'real estate', 'Residence', 'Maison', '', '', 1, 200000, 0],
  [date, 'real estate', 'Residence', 'Prêt', '', '', null, 0, loan],
  ...world.map(([envelope, quantity, amount]) => [date, 'public equity', 'ETF', 'Monde', 'XPAR:MOND', envelope, quantity, amount, 0]),
  ...(em ? [[date, 'public equity', 'ETF', 'Émergents', 'XPAR:EMER', 'PEA', ...em, 0]] : []),
  ...(stock ? [[date, 'public equity', 'Stock', 'Société A', 'XPAR:SOCA', 'CTO', ...stock, 0]] : []),
  [date, 'fiat', 'Cash', 'Livret', 'EUR', '', null, cash, 0],
]
const history = (extra = {}) =>
  table(
    'history',
    COLS,
    [
      ...record('2026-08-31', { world: [['PEA', 100, 10000], ['CTO', 50, 5000]], stock: [10, 2000], cash: 5000, loan: -100000 }),
      ...record('2026-09-30', { world: [['PEA', 100, 10000], ['CTO', 50, 5000]], stock: [10, 2000], cash: 5000, loan: -99500 }),
      // Octobre : l'ETF monde prend 10 % et 10 parts de plus au PEA ; l'action, −5 %, est vendue de moitié ; un ETF nouveau
      ...record('2026-10-31', { world: [['PEA', 110, 12100], ['CTO', 50, 5500]], em: [20, 1000], stock: [5, 950], cash: 4850, loan: -99000 }),
      ['2026-10-31', '', '', '', '', '', null, 999999, 0], // objectif : pas une position
    ],
    extra,
  )
const inout = () => table('inout', ['Date', 'In', 'Out', 'Tax'], [['2026-10-10', 1500, -200, -50], ['2026-09-10', 300, 0, 0]])
const review = (key = '2026-10', flows = inout(), usage = ['Residence']) => monthReview(history(), flows, key, usage, '2026-12-25')
const group = (side, label) => side.groups.find((item) => item.label === label)

describe('mois du bilan', () => {
  it('va d’un relevé au suivant ; le premier n’a pas de départ', () => {
    expect(reviewMonths(readWealth(history()).points)).toEqual(['2026-10', '2026-09'])
    expect(monthReview(history(), inout(), '2026-08')).toBeNull()
    expect(monthReview(history(), inout(), '2026-12')).toBeNull()
    expect(monthReview(null, null, '2026-10')).toBeNull()
  })

  it('propose le dernier mois terminé, pas celui en cours', () => {
    const current = history({ projection: { date: '2026-10-31', source_date: '2026-10-20', rows: 7 } })
    expect(defaultMonth(readWealth(current), '2026-10-22')).toBe('2026-09')
    expect(defaultMonth(readWealth(current), '2026-11-02')).toBe('2026-10')
    expect(defaultMonth(readWealth(history()), '2026-10-31')).toBe('2026-10')
    expect(defaultMonth({ points: [] }, '2026-10-22')).toBe('')
  })

  it('dit si le mois est en cours, et combien de mois il couvre', () => {
    expect(review()).toMatchObject({ inProgress: false, months: 1, start: { iso: '2026-09-30' }, end: { iso: '2026-10-31' } })
    const current = history({ projection: { date: '2026-10-31', source_date: '2026-10-20', rows: 7 } })
    expect(monthReview(current, null, '2026-10', [], '2026-10-22').inProgress).toBe(true)
    const holes = history()
    holes.rows = holes.rows.filter((row) => row.Date !== '2026-09-30')
    expect(monthReview(holes, null, '2026-10').months).toBe(2)
  })
})

describe('variation, du plus large au plus fin', () => {
  const [financial, usage] = review().sides

  it('sépare le patrimoine financier de l’usage, et retrouve la variation nette à chaque niveau', () => {
    const { change, sides, wealth } = review()
    expect(sides.map((side) => side.key)).toEqual(['financial', 'usage'])
    expect(financial.change + usage.change).toBeCloseTo(change, 6)
    expect(financial.after).toBeCloseTo(wealth.end.financial, 6)
    for (const side of sides) {
      expect(side.groups.reduce((sum, item) => sum + item.change, 0)).toBeCloseTo(side.change, 6)
      for (const item of side.groups) expect(item.tickers.reduce((sum, line) => sum + line.change, 0)).toBeCloseTo(item.change, 6)
    }
  })

  it('range les sous-types de la plus grosse variation à la plus petite', () => {
    expect(financial.groups.map((item) => [item.label, item.change])).toEqual([['ETF', 3600], ['Stock', -1050], ['Cash', -150]])
    expect(usage.groups.map((item) => [item.label, item.change])).toEqual([['Residence', 500]])
  })

  it('additionne les enveloppes d’un même ticker et sépare l’effet du prix du reste', () => {
    const world = group(financial, 'ETF').tickers[0]
    // 150 parts à +10 € : 1 500 € de prix ; 10 parts achetées à 110 € : 1 100 €
    expect(world).toMatchObject({ label: 'Monde', ticker: 'MOND', before: 15000, after: 17600, change: 2600 })
    expect(world.gain).toBeCloseTo(1500, 6)
    expect(world.flow).toBeCloseTo(1100, 6)
    expect(world.price).toBeCloseTo(0.1, 6)
    // Sans quantité, pas de prix : tout est un mouvement ; une devise n'est pas un ticker à montrer
    expect(group(financial, 'Cash').tickers[0]).toMatchObject({ ticker: '', gain: null, price: null, flow: -150 })
  })

  it('un seul bloc sans patrimoine d’usage ou sans colonne Sub Asset', () => {
    const plain = history()
    plain.rows = plain.rows.filter((row) => row.Asset !== 'real estate')
    expect(monthReview(plain, null, '2026-10', ['Residence']).sides.map((side) => side.key)).toEqual(['all'])
    const bare = history()
    bare.columns = bare.columns.filter((column) => column !== 'Sub Asset')
    const [all, ...rest] = monthReview(bare, null, '2026-10', ['Residence']).sides
    expect(rest).toEqual([])
    expect(all.groups.map((item) => item.label)).toContain('Public equity')
  })

  it('distingue deux types d’actifs qui ont le même sous-type', () => {
    const twin = history()
    for (const row of twin.rows) if (row.Asset === 'fiat' || row.Instrument === 'Société A') row['Sub Asset'] = 'Divers'
    const labels = monthReview(twin, null, '2026-10', ['Residence']).sides[0].groups.map((item) => item.label)
    expect(labels).toEqual(expect.arrayContaining(['Divers (fiat)', 'Divers (public equity)']))
  })
})

describe('ce qu’il faut retenir', () => {
  it('nomme ce qui a aidé et ce qui a pesé, par ticker', () => {
    const { best, worst } = review()
    expect(best.map((item) => item.label)).toEqual(['Monde'])
    expect(worst.map((item) => [item.label, Math.round(item.gain)])).toEqual([['Société A', -100]])
  })

  it('liste achats, ventes et lignes nouvelles, sans les liquidités ni la maison', () => {
    expect(review().moves.map((move) => [move.kind, move.label, Math.round(move.amount)])).toEqual([
      ['buy', 'Monde', 1100],
      ['new', 'Émergents', 1000],
      ['sell', 'Société A', -950],
    ])
  })
})

describe('gain et performance', () => {
  it('partage le gain entre les prix et le reste', () => {
    const { change, gain, flows, priceGain, rest } = review()
    expect(flows).toMatchObject({ inflows: 1500, outflows: 200, taxes: 50 })
    expect(gain).toBe(change - 1250)
    expect(priceGain).toBeCloseTo(1400, 6)
    expect(priceGain + rest).toBeCloseTo(gain, 6)
  })

  it('sans inout : gain et reste inconnus, la variation est entière', () => {
    expect(review('2026-10', null)).toMatchObject({ flowsKnown: false, rest: null })
  })

  it('situe le mois parmi tous les mois', () => {
    const { performance } = review()
    expect(performance.rank).toBe(1)
    expect(performance.count).toBe(2)
    expect(performance.rate).toBeGreaterThan(performance.average)
    expect(performance.year.from).toBe('2026-08-31')
  })
})

describe('Month review dans Charts', () => {
  it('est le premier onglet de Performance, celui qu’ouvre le menu, et sa page est dans le PDF', () => {
    expect(PAGE_TABS[0].map((tab) => tab.key)).toEqual(['month-review', 'annual-review', 'performance'])
    expect(PAGE_TABS[0][0].title).toBe(MENU_NAMES.monthReview)
    expect(menuKeyFor({ path: '/charts/month-review' })).toBe('month-review')
    expect(menuEntryFor('month-review')).toBe('performance')
    expect(menuEntryFor('performance')).toBe('performance')
    expect(menuKeyFor({ path: '/charts/performance' })).toBe('performance')
    expect(MENU.find((item) => item.key === 'performance').to).toBe('/charts/month-review')
    expect(sitePages()).toContain('/charts/month-review')
  })
})
