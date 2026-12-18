import { afterEach, describe, expect, it } from 'vitest'
import { DataError, columnNames, requireColumns } from '../src/lib/aggregate.js'
import { amountTable, buildChart } from '../src/lib/amounts.js'
import { FLOW_CHARTS } from '../src/lib/charts/index.js'
import { currencyColumn, filterByMonths, monthlyRows, monthsOf } from '../src/lib/charts/flowData.js'
import { chartCurrencies, selectedCurrencies } from '../src/lib/currencies.js'
import { displayCurrency } from '../src/lib/displayCurrency.js'
import { historyCleanTable, inoutCleanTable } from './fixtures/index.js'

const chart = (slug) => FLOW_CHARTS.find((spec) => spec.slug === slug)

describe('Flow lit les lignes propres', () => {
  it('les messages citent les colonnes sous le nom de la feuille', () => {
    const inout = inoutCleanTable()
    expect(columnNames(inout)).toEqual(['date', 'in', 'out', 'tax'])
    expect(() => requireColumns(inout, { value: ['Valeur'] })).toThrow(DataError)
    expect(() => requireColumns(inout, { value: ['Valeur'] })).toThrow(/date, in, out, tax/)
  })

  it('colonne de devise : le code, seulement pour une colonne de montants', () => {
    const table = { columns: ['Date', 'USD', 'Note'], types: { Date: 'date', USD: 'amount' } }
    expect(currencyColumn(table, 'USD')).toBe('USD')
    expect(currencyColumn(table, 'CHF')).toBeNull()
    expect(currencyColumn({ columns: ['EUR'] }, 'EUR')).toBeNull() // table non lue par le serveur
  })

  it('les graphiques de history se construisent à partir des lignes propres', () => {
    for (const slug of ['monthly-allocation', 'assets-over-time', 'monthly-change', 'wealth-trend']) {
      const model = buildChart(chart(slug), historyCleanTable())
      expect(model.empty ?? model.problem, slug).toBeUndefined()
      expect(model.option.series.length, slug).toBeGreaterThan(0)
    }
  })

  it('entrées, sorties et impôts : colonnes In, Out, Tax', () => {
    const model = buildChart(chart('inflows-outflows'), inoutCleanTable())
    expect(model.table.columns).toHaveLength(5)
    const text = (row) => row.join(' | ').replace(/\s/g, ' ') // espaces fines des nombres
    expect(text(model.table.rows.at(-2))).toBe('août 2026 | 4 000 € | 2 500 € | 300 € | 1 200 €')
    expect(text(model.table.rows.at(-1))).toBe('Total | 21 200 € | 7 800 € | 700 € | 12 700 €')
  })

  it('entrées, sorties et impôts : échelle log, entrées vers le haut, sorties et impôts vers le bas', () => {
    const model = buildChart(chart('inflows-outflows'), inoutCleanTable())
    const [inflow, outflow, tax] = model.option.series
    const august = 0 // premier mois de la table : août 2026
    expect(inflow.data[august]).toBeCloseTo(Math.log10(4001), 9)
    expect(outflow.data[august]).toBeCloseTo(-Math.log10(2501), 9)
    expect(tax.data[august]).toBeCloseTo(-Math.log10(301), 9)
    // Bornes : la plus grosse entrée et la plus grosse sortie du mois, pas la décade suivante
    const inflows = model.table.rows.slice(0, -1).map((row) => Number(row[1].replace(/\D/g, '')))
    const outflows = model.table.rows.slice(0, -1).flatMap((row) => [Number(row[2].replace(/\D/g, '')), Number(row[3].replace(/\D/g, ''))])
    expect(model.option.yAxis.max).toBeCloseTo(Math.log10(1 + Math.max(...inflows)), 9)
    expect(model.option.yAxis.min).toBeCloseTo(-Math.log10(1 + Math.max(...outflows)), 9)
    expect(model.option.yAxis.interval).toBe(1)
    expect(model.option.yAxis.axisLabel.formatter(model.option.yAxis.max).replace(/\s/g, ' ')).toBe(`${Math.max(...inflows).toLocaleString('fr-FR').replace(/\s/g, ' ')} €`)
    expect(model.option.yAxis.axisLabel.formatter(3).replace(/\s/g, ' ')).toBe('1 000 €')
    expect(model.option.yAxis.axisLabel.formatter(-2).replace(/\s/g, ' ')).toBe('-100 €')
  })
})

describe('Colonnes de devise lues par le serveur', () => {
  it('Brut / Net suit la colonne choisie par le serveur (« Assets USD », renommée USD), pas « Total USD »', () => {
    const table = {
      name: 'portfolio',
      columns: ['Instrument', 'Total USD', 'USD', 'Assets Master Currency'],
      types: { Instrument: 'text', USD: 'amount', 'Assets Master Currency': 'amount' },
      sheet_names: { Instrument: 'Instrument', 'Total USD': 'Total USD', USD: 'Assets USD', 'Assets Master Currency': 'Assets Master Currency' },
      rows: [{ Instrument: 'Prêt', 'Total USD': '-50', USD: -100, 'Assets Master Currency': 0 }],
    }
    const gross = amountTable(table, 'gross')
    expect(gross.rows[0].USD).toBe(0)
    expect(gross.rows[0]['Total USD']).toBe('-50')
  })
})

describe('Période de Flow : année et mois', () => {
  const table = {
    columns: ['Date', 'Asset', 'Assets Master Currency'],
    types: { Date: 'date', 'Assets Master Currency': 'amount' },
    rows: ['2025-11-30', '2025-12-31', '2026-01-31', '2026-02-28', '2026-03-31', '2026-03-15'].map((Date) => ({
      Date,
      Asset: 'fiat',
      'Assets Master Currency': 1000,
    })),
  }

  it('mois du premier au dernier relevé, de toute la période ou d’une année', () => {
    expect(monthsOf(table)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02', '2026-03'])
    expect(monthsOf(table, '2026')).toEqual(['2026-01', '2026-02', '2026-03'])
    // Un mois sans relevé (février) reste dans la liste : le curseur avance d'un mois à chaque cran
    const gap = { ...table, rows: table.rows.filter((row) => !row.Date.startsWith('2026-02')) }
    expect(monthsOf(gap, '2026')).toEqual(['2026-01', '2026-02', '2026-03'])
    expect(monthsOf({ columns: ['Autre'], rows: [] })).toEqual([])
  })

  it('garde les mois de début à fin, bornes comprises', () => {
    const dates = (filtered) => filtered.rows.map((row) => row.Date)
    expect(dates(filterByMonths(table, '2025-12', '2026-02'))).toEqual(['2025-12-31', '2026-01-31', '2026-02-28'])
    expect(dates(filterByMonths(table, '2026-03', ''))).toEqual(['2026-03-31', '2026-03-15'])
    expect(filterByMonths(table, '', '')).toBe(table)
  })

  it('Patrimoine et tendance ne suit pas le curseur des mois ; les autres graphiques de Flow, si', () => {
    expect(FLOW_CHARTS.filter((spec) => spec.allMonths).map((spec) => spec.slug)).toEqual(['wealth-trend'])
  })
})

describe('Devises de Patrimoine par devise', () => {
  const available = ['EUR', 'USD', 'CHF', 'THB', 'GBP'].map((code) => ({ code, column: code }))
  afterEach(() => {
    displayCurrency.value = 'EUR'
    chartCurrencies.value = []
  })

  it('la devise d’affichage est toujours cochée : c’est la devise principale', () => {
    displayCurrency.value = 'GBP'
    expect(selectedCurrencies(available)).toEqual(['EUR', 'USD', 'CHF', 'THB', 'GBP'])
    chartCurrencies.value = ['USD']
    expect(selectedCurrencies(available)).toEqual(['USD', 'GBP'])
  })

  it('sans colonne pour la devise d’affichage, elle n’est pas ajoutée', () => {
    displayCurrency.value = 'JPY'
    chartCurrencies.value = ['USD']
    expect(selectedCurrencies(available)).toEqual(['USD'])
  })
})

describe('relevé étalé sur plusieurs jours', () => {
  const line = (date, asset, instrument, amount) => ({ Date: date, Asset: asset, Instrument: instrument, 'Assets Master Currency': amount })
  const rows = [
    line('2026-11-06', 'public equity', 'msci world', 100),
    line('2026-11-06', 'fiat', 'livret', 50),
    line('2026-12-04', 'public equity', 'prosus', 20), // cotée la veille
    line('2026-12-05', 'public equity', 'msci world', 110),
    line('2026-12-05', 'fiat', 'livret', 50),
    line('2026-12-05', 'fiat', 'livret', 5), // deux lignes identiques le même jour : toutes deux comptent
  ]

  it('les lignes datées de quelques jours avant le dernier relevé du mois en font partie', () => {
    const december = monthlyRows(rows, 'Date').filter((row) => row.Date.startsWith('2026-12'))
    expect(december.map((row) => row.Date)).toEqual(['2026-12-05', '2026-12-05', '2026-12-05', '2026-12-05'])
    expect(december.reduce((sum, row) => sum + row['Assets Master Currency'], 0)).toBe(185)
  })

  it('une même ligne relevée deux fois dans le mois ne compte qu une fois', () => {
    const twice = [...rows, line('2026-12-01', 'public equity', 'msci world', 90)]
    const december = monthlyRows(twice, 'Date').filter((row) => row.Date.startsWith('2026-12'))
    expect(december.reduce((sum, row) => sum + row['Assets Master Currency'], 0)).toBe(185)
  })

  it('une ligne plus ancienne que la fenêtre est écartée, un objectif est gardé', () => {
    const old = [...rows, line('2026-12-20', 'fiat', 'livret', 60), { Date: '2026-12-31', 'Assets Master Currency': 300 }]
    const december = monthlyRows(old, 'Date').filter((row) => row.Date.startsWith('2026-12'))
    expect(december).toHaveLength(2) // le relevé du 20 (livret seul) et l'objectif
  })
})
