import { describe, expect, it } from 'vitest'
import { compareWithRecord, suspectLines } from '../src/lib/recordCompare.js'

const COLUMNS = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Quantity', 'Assets Master Currency', 'Liabilities Master Currency']
const line = (Asset, sub, Instrument, Quantity, value, debt = null) => ({ Asset, 'Sub Asset': sub, Instrument, Envelope: 'CTO', Quantity, 'Assets Master Currency': value, 'Liabilities Master Currency': debt })
const on = (Date, rows) => rows.map((row) => ({ ...row, Date }))
const before = [line('public equity', 'Stock', 'Alpha', 100, 10000), line('fiat', 'Livret', 'Livret Alpha', 1, 8000), line('real estate', 'Loan', 'Prêt Alpha', 1, null, -50000)]
const compare = (now, then = before, since = '2026-11-30') => compareWithRecord({ columns: COLUMNS, rows: on('2026-12-20', now) }, { columns: COLUMNS, rows: on(since, then) }, '2026-11-30', '2026-12-20')
const byName = (lines) => Object.fromEntries(lines.map((item) => [item.name, item]))

describe('compareWithRecord', () => {
  it('sépare l’argent mis de ce que le prix a rapporté ; un livret et une dette n’ont pas de prix', () => {
    const lines = byName(compare([line('public equity', 'Stock', 'Alpha', 110, 12100), line('fiat', 'Livret', 'Livret Alpha', 1, 7000), line('real estate', 'Loan', 'Prêt Alpha', 1, null, -49500)]))
    expect(lines.Alpha.flow).toBeCloseTo(1100) // 10 parts à 110
    expect(lines.Alpha.gain).toBeCloseTo(1000)
    expect(lines['Livret Alpha']).toMatchObject({ flow: -1000, gain: 0, priceRatio: null })
    expect(lines['Prêt Alpha']).toMatchObject({ flow: 500, gain: 0 })
  })

  it('ligne datée de quelques jours à côté du relevé : reconnue', () => {
    expect(byName(compare(before, before, '2026-11-27')).Alpha.before).toBe(10000)
    expect(byName(compare(before, before, '2026-11-10')).Alpha.before).toBeNull()
  })
})

describe('suspectLines', () => {
  const [alpha, livret, loan] = before
  const kinds = (now, inflow = 0, minimum = 100) => suspectLines(compare(now), inflow, minimum).map((item) => [item.name, item.kind])

  it('rien : prix qui bouge, virement d’une ligne à l’autre, vente, versement noté dans inout', () => {
    expect(kinds([line('public equity', 'Stock', 'Alpha', 100, 8500), livret, loan])).toEqual([])
    expect(kinds([line('public equity', 'Stock', 'Alpha', 140, 14000), line('fiat', 'Livret', 'Livret Alpha', 1, 4000), loan])).toEqual([])
    expect(kinds([line('fiat', 'Livret', 'Livret Alpha', 1, 18000), loan])).toEqual([]) // Alpha vendu, l'argent est sur le livret
    expect(kinds([alpha, line('fiat', 'Livret', 'Livret Alpha', 1, 12000), loan], 4000)).toEqual([])
  })

  it('ligne oubliée, montant qui saute, ligne apparue sans versement', () => {
    expect(kinds([livret, loan])).toEqual([['Alpha', 'gone']])
    expect(kinds([alpha, line('fiat', 'Livret', 'Livret Alpha', 1, 12000), loan])).toEqual([['Livret Alpha', 'jump']])
    expect(kinds([alpha, livret, loan, line('crypto', 'Bitcoin', 'Bitcoin', 1, 3000)])).toEqual([['Bitcoin', 'new']])
  })

  it('sans inout : seule une ligne disparue est signalée', () => {
    expect(kinds([alpha, line('fiat', 'Livret', 'Livret Alpha', 1, 12000), loan], null)).toEqual([])
    expect(kinds([livret, loan], null)).toEqual([['Alpha', 'gone']])
  })

  it('prix unitaire aberrant, même quand le total est juste ; une division de titres ne l’est pas', () => {
    expect(kinds([line('public equity', 'Stock', 'Alpha', 13, 10000), livret, loan])).toEqual([['Alpha', 'price']])
    expect(kinds([line('public equity', 'Stock', 'Alpha', 1000, 10000), livret, loan])).toEqual([])
  })

  it('en dessous du minimum : rien', () => {
    expect(kinds([livret, loan], 0, 20000)).toEqual([])
  })
})
