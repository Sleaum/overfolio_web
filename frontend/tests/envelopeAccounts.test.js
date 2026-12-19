import { describe, expect, it } from 'vitest'
import { addYears, envelopeAccounts, fullYears, ruleOf } from '../src/lib/envelopeAccounts.js'

const table = (columns, rows) => ({ name: 'envelopes', columns, rows: rows.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]]))) })
const COLS = ['Envelope', 'Opened', 'Contributions', 'Ceiling', 'Type']
const TODAY = '2026-12-19'

describe('types d’enveloppes', () => {
  it('reconnaît le type par le nom, ou par la colonne Type', () => {
    expect(ruleOf('PEA').kind).toBe('pea')
    expect(ruleOf('PEA-PME').kind).toBe('peaPme')
    expect(ruleOf('Assurance vie').kind).toBe('lifeInsurance')
    expect(ruleOf('Livret A').kind).toBe('livretA')
    expect(ruleOf('LDDS').kind).toBe('ldds')
    expect(ruleOf('Boursorama Vie', 'Assurance vie').kind).toBe('lifeInsurance')
    expect(ruleOf('Compte joint')).toBeNull()
  })

  it('compte les années et ajoute des années à une date', () => {
    expect(fullYears('2019-03-12', '2026-12-19')).toBe(7)
    expect(fullYears('2019-12-20', '2026-12-19')).toBe(6)
    expect(addYears('2024-02-29', 5)).toBe('2029-02-28')
  })
})

describe('plafonds et dates clés', () => {
  const accounts = envelopeAccounts(
    table(COLS, [
      ['PEA', '2022-03-12', 24000, '', ''],
      ['Assurance vie', '2015-06-01', 30000, '', ''],
      ['Livret A', '2010-01-05', 22950, '', ''],
      ['Boursorama Vie', '2021-09-20', 8000, '', 'Assurance vie'],
      ['LEP', '', '', 7000, ''],
      ['', '2020-01-01', 1, '', ''], // sans nom : ignorée
    ]),
    TODAY,
  )

  it('donne le plafond connu, ce qu’il reste à verser et la date clé', () => {
    const [pea, life, livret, boursorama, lep] = accounts
    expect(accounts).toHaveLength(5)
    expect(pea).toMatchObject({ kind: 'pea', years: 4, ceiling: 150000, room: 126000, keyDate: '2027-03-12', keyReached: false, keyYears: 5 })
    expect(pea.share).toBeCloseTo(0.16)
    expect(life).toMatchObject({ ceiling: null, room: null, keyDate: '2023-06-01', keyReached: true })
    expect(livret).toMatchObject({ ceiling: 22950, room: 0, share: 1, keyDate: null })
    expect(boursorama).toMatchObject({ kind: 'lifeInsurance', keyDate: '2029-09-20' })
    // Plafond de la feuille avant celui du site ; sans date ni versements
    expect(lep).toMatchObject({ ceiling: 7000, contributions: null, room: null, opened: null, years: null })
  })

  it('convertit les plafonds connus dans la devise d’affichage', () => {
    const [pea] = envelopeAccounts(table(COLS, [['PEA', '2022-03-12', 24000, '', '']]), TODAY, (eur) => eur * 2)
    expect(pea.ceiling).toBe(300000)
    expect(envelopeAccounts(table(['Envelope'], [['PEA']]), TODAY, () => null)[0].ceiling).toBeNull()
  })

  it('rien sans onglet ni colonne Envelope', () => {
    expect(envelopeAccounts(null, TODAY)).toEqual([])
    expect(envelopeAccounts(table(['Opened'], [['2020-01-01']]), TODAY)).toEqual([])
  })
})
