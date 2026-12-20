// Réglages de la page Models > FIRE, gardés sur le profil (fire, PUT /api/profile/) : retrouvés sur tous tes appareils.
// { expenses: dépenses annuelles (vide : celles de l'onglet budget), withdrawalRate: taux de retrait en % (vide : 4),
//   inflation: % par an (vide : 2), birthYear: année de naissance, pensionAge: âge de la retraite (vide : 64),
//   partTime: revenu mensuel d'un temps partiel (Barista FIRE), pension: pension mensuelle estimée (le pont jusqu'à la
//   retraite) } ; chaque valeur peut manquer.
// Le rendement et l'épargne mensuelle sont ceux de ton objectif (lib/goal.js), partagés avec Target et Simulation.

import { createProfileSetting } from './profileSetting.js'

/** Bornes de chaque réglage (les mêmes que _clean_fire côté serveur) ; `whole` : nombre entier. */
export const FIRE_LIMITS = {
  expenses: { min: 0, max: 1e9 },
  withdrawalRate: { min: 1, max: 10 },
  inflation: { min: -5, max: 20 },
  birthYear: { min: 1900, max: 2100, whole: true },
  pensionAge: { min: 40, max: 80, whole: true },
  partTime: { min: 0, max: 1e8 },
  pension: { min: 0, max: 1e7 },
}

/** Réglages reçus (profil ou choix) -> réglages propres (vides retirés), ou null s'ils ne sont pas valables. */
export function cleanFire(raw) {
  if (raw === null || raw === undefined) return {}
  if (typeof raw !== 'object' || Array.isArray(raw)) return null
  const fire = {}
  for (const [key, value] of Object.entries(raw)) {
    const limit = FIRE_LIMITS[key]
    if (!limit) return null
    if (value === null || value === undefined) continue
    if (typeof value !== 'number' || !Number.isFinite(value) || value < limit.min || value > limit.max) return null
    if (limit.whole && !Number.isInteger(value)) return null
    fire[key] = value
  }
  return fire
}

export const fireSetting = createProfileSetting({ field: 'fire', default: () => ({}), validate: cleanFire })

/** Réglages FIRE (réactifs) : {} tant que rien n'est réglé. */
export const fireSettings = fireSetting.value
/** Dernière erreur d'enregistrement (message déjà traduit), sinon ''. */
export const fireError = fireSetting.error

/** Change un ou plusieurs réglages (null : revenir à la valeur par défaut) et les enregistre sur le profil. */
export function updateFire(patch) {
  const next = { ...fireSettings.value, ...patch }
  for (const key of Object.keys(next)) if (next[key] === null) delete next[key]
  return fireSetting.set(next)
}
