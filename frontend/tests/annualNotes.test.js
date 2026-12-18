import { describe, expect, it, vi } from 'vitest'

vi.mock('../src/lib/api.js', async (importOriginal) => ({ ...(await importOriginal()), saveProfile: vi.fn() }))

const { saveProfile } = await import('../src/lib/api.js')
const { MAX_NOTE_LENGTH, annualNotes, cleanNotes, saveNote } = await import('../src/lib/annualNotes.js')
const { SETTINGS } = await import('../src/lib/profile.js')
const { annualNotesSetting } = await import('../src/lib/annualNotes.js')

describe('tes décisions pour l’année suivante', () => {
  it('garde une note par année, sans note vide', () => {
    expect(cleanNotes({ 2025: 'Renforcer le PEA', 2024: '  ' })).toEqual({ 2025: 'Renforcer le PEA' })
    expect(cleanNotes(null)).toEqual({})
    for (const bad of [[], 'x', { 25: 'x' }, { 2025: 3 }, { 2025: 'x'.repeat(MAX_NOTE_LENGTH + 1) }]) expect(cleanNotes(bad)).toBeNull()
  })

  it('enregistre la note de l’année sur le profil, et la retire quand elle est vidée', async () => {
    saveProfile.mockImplementation(async (body) => body)
    await saveNote('2025', 'Ouvrir un PER')
    expect(saveProfile).toHaveBeenLastCalledWith({ annual_notes: { 2025: 'Ouvrir un PER' } })
    expect(annualNotes.value).toEqual({ 2025: 'Ouvrir un PER' })
    await saveNote('2026', 'Rembourser le prêt')
    expect(annualNotes.value).toEqual({ 2025: 'Ouvrir un PER', 2026: 'Rembourser le prêt' })
    await saveNote('2025', '')
    expect(saveProfile).toHaveBeenLastCalledWith({ annual_notes: { 2026: 'Rembourser le prêt' } })
  })

  it('fait partie des réglages du profil', () => {
    expect(SETTINGS).toContain(annualNotesSetting)
  })
})
