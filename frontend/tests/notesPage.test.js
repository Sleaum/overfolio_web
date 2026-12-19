import { describe, expect, it } from 'vitest'
import { buildChart, setAmountMode, sharedNotes } from '../src/lib/amounts.js'

const table = {
  columns: ['Date', 'Asset', 'Assets Master Currency'],
  rows: [{ Date: '2026-12-01', Asset: 'stock', 'Assets Master Currency': 100 }, { Date: '2027-01-01', Asset: 'stock', 'Assets Master Currency': 110 }],
  projection: { date: '2027-01-01', source_date: '2026-12-18', rows: 1 },
}
const spec = (amounts) => ({ amounts, projection: true, build: () => ({ option: {}, note: 'Note propre.' }) })

describe('notes d’une page de plusieurs graphiques : une seule fois', () => {
  it('la carte ne répète pas la nature des montants ni le mois recopié', () => {
    setAmountMode('net')
    const alone = buildChart(spec(true), table).note
    expect(alone).toContain('Montants nets')
    expect(alone).toContain('Dernier point')
    expect(buildChart(spec(true), table, {}, { shared: true }).note).toBe('Note propre.')
  })

  it('« Tes dettes » garde sa phrase, qui diffère de celle de la page', () => {
    expect(buildChart(spec('debt'), table, {}, { shared: true }).note).toContain('tes dettes')
  })

  it('la page écrit chaque note commune une fois', () => {
    setAmountMode('gross')
    const notes = sharedNotes([{ spec: spec(true), data: table }, { spec: spec(true), data: table }, { spec: { table: 'inout' }, data: null }])
    expect(notes).toHaveLength(2)
    expect(notes[0]).toContain('Montants bruts')
    expect(notes[1]).toContain('Dernier point')
    expect(sharedNotes([{ spec: { amounts: false }, data: null }])).toEqual([])
  })
})
