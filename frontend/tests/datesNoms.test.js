import { describe, expect, it } from 'vitest'
import { monthsSubtitle, recordsUntil } from '../src/lib/charts/flowData.js'
import { performanceByGroup } from '../src/lib/charts/subAssetPerformance.js'
import { projectionNote } from '../src/lib/amounts.js'

const plain = (text) => text.replace(/\s/g, ' ')

describe('dates des sous-titres et des notes : jamais une date pas encore arrivée', () => {
  const table = {
    columns: ['Date'],
    rows: [{ Date: '2026-12-01' }, { Date: '2027-01-01' }],
    projection: { date: '2027-01-01', source_date: '2026-12-18', rows: 1 },
  }

  it('donne la date des positions quand le dernier point est le mois prochain recopié', () => {
    expect(plain(recordsUntil(table, '2027-01-01'))).toBe('Relevés jusqu’à tes positions du 18 décembre 2026.')
    expect(plain(monthsSubtitle([{ iso: '2026-12-01' }, { iso: '2027-01-01' }], table))).toContain('18 décembre 2026')
  })

  it('garde la date du relevé sinon', () => {
    expect(plain(recordsUntil(table, '2026-12-01'))).toBe('Relevés jusqu’au 1er décembre 2026.')
    expect(plain(monthsSubtitle([{ iso: '2026-11-01' }], null))).toBe('Relevés jusqu’au 1er novembre 2026.')
  })

  it('la note du mois recopié ne cite que la date des positions', () => {
    const note = plain(projectionNote(table))
    expect(note).toContain('18 décembre 2026')
    expect(note).not.toContain('2027')
  })
})

describe('noms des groupes de Variation par sous-type', () => {
  const COLUMNS = ['Date', 'Asset', 'Sub Asset', 'Instrument', 'Envelope', 'Quantity', 'Assets Master Currency']
  const row = (date, instrument, amount) => ({ Date: date, Asset: 'public equity', 'Sub Asset': 'etf', Instrument: instrument, Envelope: 'PEA', Quantity: 1, 'Assets Master Currency': amount })

  it('ne répète pas « ETF » quand l’instrument commence déjà par ETF', () => {
    const table = {
      columns: COLUMNS,
      rows: [row('2026-11-01', 'ETF MSCI World', 100), row('2026-11-01', 'MSCI Europe', 100), row('2026-12-01', 'ETF MSCI World', 110), row('2026-12-01', 'MSCI Europe', 105)],
    }
    const labels = performanceByGroup(table, [30]).groups.map((group) => group.label)
    expect(labels).toEqual(expect.arrayContaining(['ETF MSCI World', 'ETF MSCI Europe']))
  })
})
