// Réglages de la page Plan > Estate, gardés sur le profil (estate, PUT /api/profile/) : retrouvés sur tous tes
// appareils. Schéma : ESTATE_SCHEMA, le même que backend/profiles/estate.py (les garder identiques). Chaque forme :
// ['bool'], ['number', min, max], ['int', min, max], ['choice', [valeurs]], ['text', longueur], ['note', longueur]
// (texte refusé s'il ressemble à un secret : looksSecret), ['date'], ['list', nombre, forme], ['object', { clé: forme }],
// ['map', nombre, longueur, forme]. Chaque valeur peut manquer.

import { recordChange } from './planHistory.js'
import { createProfileSetting } from './profileSetting.js'

const YEAR = ['int', 1900, 2100]
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
// Ce qui ressemble à un secret : 12 mots en minuscules de 3 à 8 lettres d'affilée (phrase de récupération), ou 32
// caractères ou plus sans espace (clé privée, jeton). Les mêmes que SEED et TOKEN de backend/profiles/estate.py.
const SEED = /(?:\b[a-z]{3,8}\s+){11,}[a-z]{3,8}\b/
const TOKEN = /[A-Za-z0-9+/=_-]{32,}/

/** Vrai si `text` ressemble à une phrase de récupération, une clé ou un jeton : le dossier ne les garde jamais. */
export const looksSecret = (text) => SEED.test(text) || TOKEN.test(text)

export const ESTATE_SCHEMA = {
  // Ta famille : situation, part du patrimoine qui t'appartient (%), année de naissance du conjoint ou partenaire
  status: ['choice', ['single', 'married', 'pacs']],
  share: ['number', 0, 100],
  spouseBirthYear: YEAR,
  // Option du conjoint : 1/4 en pleine propriété, tout en usufruit, quotité disponible, 1/4 + 3/4 en usufruit
  spouseOption: ['choice', ['quarter', 'usufruct', 'available', 'mixed']],
  lastSurvivor: ['bool'], // donation au dernier vivant
  will: ['bool'], // testament en faveur du partenaire de PACS
  children: ['list', 10, ['object', { birthYear: YEAR, common: ['bool'], disabled: ['bool'] }]],
  grandchildren: ['list', 30, ['object', { birthYear: YEAR }]],
  // Donations déjà faites : date, bénéficiaire (« child-0 », « grandchild-1 »…), montant en euros, dispositif
  gifts: ['list', 100, ['object', { date: ['date'], to: ['text', 20], amount: ['number', 0, 1e10], kind: ['choice', ['allowance', 'familyCash', 'housing']] }]],
  // Âge jusqu'où suivre le calendrier de donations et comparer (vide : 90)
  horizonAge: ['int', 50, 110],
  // Démarches (testament, clause bénéficiaire, mandat de protection future, accès aux cryptos) : faite, dernière revue
  checks: ['map', 10, 20, ['object', { done: ['bool'], reviewed: ['date'] }]],
  // Calculer avec les règles en discussion (Risques)
  proposed: ['bool'],
  // Dossier de transmission : interlocuteurs, où sont les documents, où sont les instructions d'accès aux cryptos
  contacts: ['list', 20, ['object', { role: ['choice', ['notary', 'bank', 'insurer', 'advisor', 'accountant', 'other']], name: ['note', 100], contact: ['note', 200] }]],
  documents: ['note', 2000],
  cryptoWhere: ['note', 500],
  // Pays de résidence fiscale : toi (« me »), ton conjoint (« spouse »), chaque enfant (« child-0 »…) ; vide : France
  countries: ['map', 12, 20, ['choice', ['FR', 'TH']]],
  // Montages (« sci », « holding ») : montant placé et coût annuel, en euros
  structures: ['map', 5, 20, ['object', { amount: ['number', 0, 1e11], cost: ['number', 0, 1e8] }]],
  // Durabilité : tes dépenses par an (en euros ; vide : celles de FIRE), gouvernance familiale (points faits)
  lifestyle: ['number', 0, 1e8],
  governance: ['map', 10, 20, ['bool']],
  // Régime choisi pour une ligne de portfolio (clé « enveloppe|nom ») quand il diffère de celui par défaut
  assetRegimes: ['map', 300, 200, ['choice', ['estate', 'residence', 'lifeInsurance', 'dutreil', 'notMine']]],
  // Chaque contrat d'assurance vie (clé : son enveloppe) : primes versées après 70 ans (en euros), bénéficiaires
  insurance: ['map', 50, 200, ['object', { after70: ['number', 0, 1e10], after70Value: ['number', 0, 1e10], beneficiaries: ['choice', ['children', 'spouse', 'half']] }]],
}

class Invalid extends Error {}

const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

function check(spec, value) {
  const [kind] = spec
  if (kind === 'bool') {
    if (typeof value !== 'boolean') throw new Invalid()
    return value
  }
  if (kind === 'number' || kind === 'int') {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < spec[1] || value > spec[2]) throw new Invalid()
    if (kind === 'int' && !Number.isInteger(value)) throw new Invalid()
    return value
  }
  if (kind === 'choice') {
    if (typeof value !== 'string' || !spec[1].includes(value)) throw new Invalid()
    return value
  }
  if (kind === 'text') {
    if (typeof value !== 'string' || value.length > spec[1]) throw new Invalid()
    return value
  }
  if (kind === 'note') {
    if (typeof value !== 'string' || value.length > spec[1] || looksSecret(value)) throw new Invalid()
    return value
  }
  if (kind === 'date') {
    if (typeof value !== 'string' || !DATE.test(value)) throw new Invalid()
    return value
  }
  if (kind === 'list') {
    if (!Array.isArray(value) || value.length > spec[1]) throw new Invalid()
    return value.map((item) => check(spec[2], item))
  }
  if (kind === 'object') {
    if (!isPlainObject(value)) throw new Invalid()
    const out = {}
    for (const [key, item] of Object.entries(value)) {
      if (!(key in spec[1])) throw new Invalid()
      if (item !== null && item !== undefined) out[key] = check(spec[1][key], item)
    }
    return out
  }
  if (kind === 'map') {
    if (!isPlainObject(value) || Object.keys(value).length > spec[1]) throw new Invalid()
    const out = {}
    for (const [key, item] of Object.entries(value)) {
      if (!key || key.length > spec[2]) throw new Invalid()
      if (item !== null && item !== undefined) out[key] = check(spec[3], item)
    }
    return out
  }
  throw new Invalid()
}

/** Réglages reçus (profil ou choix) -> réglages propres (vides retirés), ou null s'ils ne suivent pas le schéma. */
export function cleanEstate(raw) {
  if (raw === null || raw === undefined) return {}
  try {
    return check(['object', ESTATE_SCHEMA], raw)
  } catch {
    return null
  }
}

export const estateSetting = createProfileSetting({ field: 'estate', default: () => ({}), validate: cleanEstate, record: recordChange })

/** Réglages de la page (réactifs) : {} tant que rien n'est réglé. */
export const estateSettings = estateSetting.value
/** Dernière erreur d'enregistrement (message déjà traduit), sinon ''. */
export const estateError = estateSetting.error

/** Change un ou plusieurs réglages (null : retirer) et les enregistre sur le profil. */
export function updateEstate(patch) {
  const next = { ...estateSettings.value, ...patch }
  for (const key of Object.keys(next)) if (next[key] === null || next[key] === undefined) delete next[key]
  return estateSetting.set(next)
}
