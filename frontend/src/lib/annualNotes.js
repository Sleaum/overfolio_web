// Tes décisions pour l'année suivante, notées en bas de la page Annual review : une note par année du bilan.
// Gardées sur le profil (annual_notes, PUT /api/profile/ : remplacées en entier, une note vide est retirée) et
// retrouvées sur tous tes appareils ; enregistrement et retour en arrière : lib/profileSetting.js.

import { createProfileSetting } from './profileSetting.js'

export const MAX_NOTE_LENGTH = 5000
const YEAR = /^\d{4}$/

/** Notes reçues (profil) -> { "2025": "texte" } sans note vide, ou null si elles ne sont pas valables. */
export function cleanNotes(raw) {
  if (raw === null || raw === undefined) return {}
  if (typeof raw !== 'object' || Array.isArray(raw)) return null
  const notes = {}
  for (const [year, text] of Object.entries(raw)) {
    if (!YEAR.test(year) || typeof text !== 'string' || text.length > MAX_NOTE_LENGTH) return null
    if (text.trim()) notes[year] = text
  }
  return notes
}

export const annualNotesSetting = createProfileSetting({ field: 'annual_notes', default: () => ({}), validate: cleanNotes })

/** Toutes tes notes (réactif) : { "2025": "texte" }. */
export const annualNotes = annualNotesSetting.value

/** Dernière erreur d'enregistrement (message déjà traduit), sinon ''. */
export const annualNotesError = annualNotesSetting.error

/** Enregistre la note de l'année `year` (texte vide : la note est retirée) ; renvoie true si elle est enregistrée. */
export function saveNote(year, text) {
  const next = { ...annualNotes.value }
  if (String(text ?? '').trim()) next[year] = String(text).slice(0, MAX_NOTE_LENGTH)
  else delete next[year]
  return annualNotesSetting.set(next)
}
