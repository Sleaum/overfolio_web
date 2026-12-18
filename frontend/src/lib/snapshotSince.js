// Date de départ de la quatrième variation de Snapshot (« Depuis une date »), AAAA-MM-JJ ; '' = aucune choisie.
// Gardée par le navigateur (préférence « snapshotSince ») et, connecté, sur le profil (snapshot_since) : retrouvée sur
// tous ses appareils. Enregistrement et retour en arrière : lib/profileSetting.js. Le calcul : customChange de
// lib/snapshot.js.

import { createProfileSetting } from './profileSetting.js'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** Date reçue (profil, navigateur ou champ date) -> 'AAAA-MM-JJ' valable, '' pour aucune, ou null si non valable. */
export function cleanSince(raw) {
  if (raw === null || raw === undefined || raw === '') return ''
  if (typeof raw !== 'string' || !ISO_DATE.test(raw)) return null
  const [year, month, day] = raw.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  const valid = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return valid && year >= 1900 && year <= 2200 ? raw : null
}

export const snapshotSinceSetting = createProfileSetting({
  field: 'snapshot_since',
  preference: 'snapshotSince',
  default: '',
  validate: cleanSince,
  toPreference: (value) => value,
  onlyWhenSignedIn: true,
})

/** Date choisie (réactive), '' sans choix. */
export const snapshotSince = snapshotSinceSetting.value
