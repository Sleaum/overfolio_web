// Réglages de la page Plan > FIRE, gardés sur le profil (fire, PUT /api/profile/) : retrouvés sur tous tes appareils.
// { expenses: dépenses annuelles (vide : celles de l'onglet budget), withdrawalRate: taux de retrait en % (d'autrefois, plus lu),
//   inflation: % par an (vide : 2), birthYear: année de naissance, pensionAge: âge de la retraite (vide : 64),
//   partTime: revenu mensuel d'un temps partiel (Barista FIRE), pension: pension mensuelle estimée (le pont jusqu'à la
//   retraite), pensions: { âge: montant mensuel } (retraite selon l'âge de départ, d'après info-retraite.fr),
//   pensionStart: date du premier départ (AAAA-MM ; d'autrefois, plus lue), pensionYield: rendement des sommes placées (% par an, vide : 3),
//   pensionHorizon: jusqu'à quel âge (vide : 90), pensionHidden: âges décochés sur le graphique (les autres sont
//   affichés) } ; chaque valeur peut manquer.
// Le rendement et l'épargne mensuelle sont ceux de ton objectif (lib/goal.js), partagés avec toute la rubrique Plan.

import { recordChange } from './planHistory.js'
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
  pensionYield: { min: -5, max: 20 },
  pensionHorizon: { min: 60, max: 120, whole: true },
}

/** Retraite selon l'âge de départ : au plus 20 âges, de 40 à 80 ans, un montant mensuel chacun (0 à 10 millions). */
export const PENSION_AGES = { min: 40, max: 80, count: 20 }

/** {"64": 1500, …} -> mêmes paires (âge en texte), ou null si elles ne sont pas valables. */
function cleanPensions(raw) {
  if (typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).length > PENSION_AGES.count) return null
  const pensions = {}
  for (const [age, amount] of Object.entries(raw)) {
    const n = Number(age)
    if (!/^\d+$/.test(age) || n < PENSION_AGES.min || n > PENSION_AGES.max) return null
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > 1e7) return null
    pensions[String(n)] = amount
  }
  return pensions
}

/** Réglages reçus (profil ou choix) -> réglages propres (vides retirés), ou null s'ils ne sont pas valables. */
export function cleanFire(raw) {
  if (raw === null || raw === undefined) return {}
  if (typeof raw !== 'object' || Array.isArray(raw)) return null
  const fire = {}
  for (const [key, value] of Object.entries(raw)) {
    if (value === null || value === undefined) {
      if (!FIRE_LIMITS[key] && !['pensions', 'pensionStart', 'pensionHidden'].includes(key)) return null
      continue
    }
    if (key === 'pensions') {
      const pensions = cleanPensions(value)
      if (!pensions) return null
      fire.pensions = pensions
      continue
    }
    if (key === 'pensionHidden') {
      if (!Array.isArray(value) || value.length > PENSION_AGES.count) return null
      if (!value.every((age) => Number.isInteger(age) && age >= PENSION_AGES.min && age <= PENSION_AGES.max)) return null
      fire.pensionHidden = [...new Set(value)].sort((a, b) => a - b)
      continue
    }
    if (key === 'pensionStart') {
      if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null
      fire.pensionStart = value
      continue
    }
    const limit = FIRE_LIMITS[key]
    if (!limit) return null
    if (typeof value !== 'number' || !Number.isFinite(value) || value < limit.min || value > limit.max) return null
    if (limit.whole && !Number.isInteger(value)) return null
    fire[key] = value
  }
  return fire
}

export const fireSetting = createProfileSetting({ field: 'fire', default: () => ({}), validate: cleanFire, record: recordChange })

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
