import { describe, expect, it } from 'vitest'
import { connectionSteps, sameDay } from '../src/lib/connectionSteps.js'

const TABS = ['portfolio', 'history']
// Le jour des chargements des exemples (6 décembre) : l'actualisation est du jour
const NOW = '2026-12-06T15:00:00Z'
const config = (extra = {}) => ({ mode: 'public_link', values: { sheet_id: 'abc', doc_name: 'overfolio' }, updated_at: '2026-12-06T10:00:00Z', ...extra })
const synced = (at) => TABS.map((name) => ({ name, row_count: 10, synced_at: at }))
const statuses = (model) => model.steps.map((step) => step.status)

describe('suivi des étapes de la connexion', () => {
  it('rien d’enregistré : le mode est choisi par défaut, la feuille est l’étape en cours', () => {
    const model = connectionSteps({ now: NOW, config: { mode: 'none', values: {} }, method: 'public_link', tabs: TABS, tables: [] })
    expect(statuses(model)).toEqual(['done', 'current', 'todo', 'todo'])
    expect(model.done).toBe(1)
  })

  it('feuille enregistrée, onglets jamais lus : actualisation en cours', () => {
    const model = connectionSteps({ now: NOW, config: config(), method: 'public_link', tabs: TABS, tables: [] })
    expect(statuses(model)).toEqual(['done', 'done', 'done', 'current'])
    expect(model.steps[1].info.name).toBe('overfolio')
  })

  it('tous les onglets lus après le dernier réglage : tout est fait', () => {
    const model = connectionSteps({ now: NOW, config: config(), method: 'public_link', tabs: TABS, tables: synced('2026-12-06T10:05:00Z') })
    expect(model.done).toBe(4)
    expect(model.steps[3].info).toMatchObject({ count: 2, date: '2026-12-06T10:05:00Z' })
  })

  it('onglets en base lus dans une autre feuille : actualiser de nouveau', () => {
    const tables = synced('2026-12-06T10:05:00Z').map((table) => ({ ...table, current: false }))
    const model = connectionSteps({ now: NOW, config: config(), method: 'public_link', tabs: TABS, tables })
    expect(statuses(model)[3]).toBe('current')
    expect(model.steps[3].info).toMatchObject({ count: 0, reason: 'otherDocument' })
  })

  it('mêmes réglages enregistrés de nouveau après la lecture : rien à actualiser', () => {
    const model = connectionSteps({ now: NOW, config: config({ updated_at: '2026-12-06T11:00:00Z' }), method: 'public_link', tabs: TABS, tables: synced('2026-12-06T10:05:00Z') })
    expect(model.done).toBe(4)
  })

  it('un onglet de la liste pas encore en base : actualisation à faire', () => {
    const model = connectionSteps({ now: NOW, config: config(), method: 'public_link', tabs: [...TABS, 'budget'], tables: synced('2026-12-06T10:05:00Z') })
    expect(statuses(model)[3]).toBe('current')
  })

  it('autre mode choisi que celui enregistré : la feuille ou le fichier est à refaire, et la suite attend', () => {
    const model = connectionSteps({ now: NOW, config: config(), method: 'excel', tabs: TABS, tables: synced('2026-12-06T10:05:00Z') })
    expect(statuses(model)).toEqual(['done', 'current', 'todo', 'todo'])
    expect(model.method).toBe('excel')
  })

  it('fichier Excel importé : son nom', () => {
    const model = connectionSteps({ now: NOW, config: { mode: 'excel', values: { doc_name: 'x.xlsx' }, excel: { name: 'overfolio.xlsx' } }, method: 'excel', tabs: TABS, tables: [] })
    expect(model.steps[1]).toMatchObject({ status: 'done', info: { name: 'overfolio.xlsx', method: 'excel' } })
  })

  describe('Drive (compte Google)', () => {
    const drive = (google, extra = {}) => config({ mode: 'google', values: { sheet_id: 'abc', doc_name: 'Ma feuille' }, google, ...extra })
    const ok = { available: true, signed_in: true, authorized: true }

    it('feuille choisie, accès accordé : faite', () => {
      const model = connectionSteps({ now: NOW, config: drive(ok), method: 'google', tabs: TABS, tables: synced('2026-12-06T10:05:00Z') })
      expect(model.done).toBe(4)
    })

    it('accès retiré : la feuille est à refaire, même enregistrée, et la suite attend', () => {
      const model = connectionSteps({ now: NOW, config: drive({ ...ok, authorized: false }), method: 'google', tabs: TABS, tables: synced('2026-12-06T10:05:00Z') })
      expect(statuses(model)).toEqual(['done', 'current', 'todo', 'todo'])
      expect(model.steps[1].info.reason).toBe('googleRevoked')
    })

    it('pas encore d’accès, ou pas connecté : la raison est dite', () => {
      const link = config({ google: { ...ok, authorized: false } })
      expect(connectionSteps({ now: NOW, config: link, method: 'google', tabs: TABS }).steps[1].info.reason).toBe('googleAuthorize')
      const signedOut = config({ google: { available: true, signed_in: false, authorized: false } })
      expect(connectionSteps({ now: NOW, config: signedOut, method: 'google', tabs: TABS }).steps[1].info.reason).toBe('googleSignIn')
    })

    it('Drive indisponible sur ce serveur : le mode est à changer', () => {
      const model = connectionSteps({ now: NOW, config: config({ google: { available: false } }), method: 'google', tabs: TABS })
      expect(statuses(model)).toEqual(['current', 'todo', 'todo', 'todo'])
      expect(model.steps[0].info.reason).toBe('googleUnavailable')
      expect(model.steps[1].info.reason).toBe('')
    })
  })

  it('mode Excel enregistré mais fichier plus gardé par le serveur : à importer de nouveau', () => {
    const model = connectionSteps({ now: NOW, config: { mode: 'excel', values: { doc_name: 'x.xlsx' }, excel: null }, method: 'excel', tabs: TABS, tables: [] })
    expect(model.steps[1]).toMatchObject({ status: 'current', info: { reason: 'excelMissing' } })
  })

  it('lien enregistré : les réglages Google ne comptent pas', () => {
    const model = connectionSteps({ now: NOW, config: config({ google: { available: false, signed_in: false, authorized: false } }), method: 'public_link', tabs: TABS, tables: synced('2026-12-06T10:05:00Z') })
    expect(model.done).toBe(4)
  })

  describe('actualisation du jour', () => {
    it('chargé un jour d’avant : plus à jour, l’actualisation redevient l’étape en cours', () => {
      const model = connectionSteps({ config: config(), method: 'public_link', tabs: TABS, tables: synced('2026-12-06T10:05:00Z'), now: '2026-12-07T12:00:00Z' })
      expect(statuses(model)).toEqual(['done', 'done', 'done', 'current'])
      expect(model.done).toBe(3)
      expect(model.steps[3].info).toMatchObject({ count: 2, reason: 'stale', date: '2026-12-06T10:05:00Z' })
    })

    it('un onglet chargé la veille, l’autre aujourd’hui : pas à jour, date du plus ancien', () => {
      const tables = [
        { name: 'portfolio', row_count: 10, synced_at: '2026-12-07T08:00:00Z' },
        { name: 'history', row_count: 10, synced_at: '2026-12-06T10:05:00Z' },
      ]
      const model = connectionSteps({ config: config(), method: 'public_link', tabs: TABS, tables, now: '2026-12-07T12:00:00Z' })
      expect(model.steps[3]).toMatchObject({ status: 'current', info: { reason: 'stale', date: '2026-12-06T10:05:00Z' } })
    })

    it('autre feuille : cette raison passe avant « pas à jour »', () => {
      const tables = synced('2026-12-06T10:05:00Z').map((table) => ({ ...table, current: false }))
      const model = connectionSteps({ config: config(), method: 'public_link', tabs: TABS, tables, now: '2026-12-07T12:00:00Z' })
      expect(model.steps[3].info.reason).toBe('otherDocument')
    })

    it('même jour du calendrier, à l’heure du navigateur', () => {
      expect(sameDay(new Date(2026, 11, 19, 22, 21), new Date(2026, 11, 19, 0, 5))).toBe(true)
      expect(sameDay(new Date(2026, 11, 19, 22, 21), new Date(2026, 11, 20, 0, 5))).toBe(false)
      expect(sameDay(new Date(2025, 11, 20, 9, 0), new Date(2026, 11, 20, 9, 0))).toBe(false)
    })
  })
})
