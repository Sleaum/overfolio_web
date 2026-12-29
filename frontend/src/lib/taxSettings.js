// Page Taxes : ton pays, ce que tu saisis pour chaque année de revenus (cases de la déclaration) et les baisses de
// quantité qui ne sont pas des ventes. Gardé sur le profil (taxes, PUT /api/profile/) et retrouvé sur tous tes appareils.
// { country: 'FR', years: { "2026": { situation: 'single' | 'couple', parts, salary1, … } }, ignored: [id de vente] } ;
// montants en euros. Même schéma que backend/profiles/taxes.py. Impôts : lib/taxes/.

import { createProfileSetting } from './profileSetting.js'
import { TAX_COUNTRIES } from './taxes/rules.js'

/**
 * Champs d'une année : `code` et `code2` (conjoint), cases de la déclaration 2042 des revenus 2025, vérifiées sur le
 * formulaire de la DGFiP (à revoir chaque année) ; `group` : bloc du formulaire.
 */
export const TAX_FIELDS = [
  { key: 'salary1', group: 'income', code: '1AJ' },
  { key: 'salary2', group: 'income', code: '1BJ', couple: true },
  { key: 'pension1', group: 'income', code: '1AS' },
  { key: 'pension2', group: 'income', code: '1BS', couple: true },
  { key: 'costs1', group: 'income', code: '1AK' },
  { key: 'costs2', group: 'income', code: '1BK', couple: true },
  { key: 'withheld', group: 'paid', code: '8HV + 8IV + 8HW + 8IW' },
  { key: 'prepaid', group: 'paid', code: '2CK' },
  { key: 'bankSocial', group: 'paid', code: '' },
  { key: 'credits', group: 'paid', code: '' },
]
/** Cases où vont les résultats de la page : [clé du libellé, case]. */
export const RESULT_CODES = [
  ['dividends', '2DC'],
  ['interest', '2TR'],
  ['securitiesGain', '3VG'],
  ['securitiesLoss', '3VH'],
  ['cryptoGain', '3AN'],
  ['cryptoLoss', '3BN'],
  ['scaleCapital', '2OP'],
  ['scaleCrypto', '3CN'],
]

const AMOUNTS = new Set(TAX_FIELDS.map((field) => field.key))
const MAX_AMOUNT = 1e9
export const PARTS = { min: 1, max: 20, step: 0.25 }
const MAX_YEARS = 30
const MAX_IGNORED = 500
const YEAR = /^(19|20|21)\d{2}$/

const isPlain = (raw) => typeof raw === 'object' && raw !== null && !Array.isArray(raw)
const isNumber = (raw, min, max) => typeof raw === 'number' && Number.isFinite(raw) && raw >= min && raw <= max

function cleanYear(raw) {
  if (!isPlain(raw)) return null
  const entry = {}
  for (const [key, value] of Object.entries(raw)) {
    if (value === null || value === undefined) continue
    const valid =
      key === 'situation'
        ? value === 'single' || value === 'couple'
        : key === 'parts'
          ? isNumber(value, PARTS.min, PARTS.max) && Number.isInteger(value * 4)
          : AMOUNTS.has(key) && isNumber(value, 0, MAX_AMOUNT)
    if (!valid) return null
    entry[key] = value
  }
  return entry
}

/** Réglages reçus (profil ou saisie) -> mêmes réglages, ou null s'ils ne sont pas valables. */
export function cleanTaxes(raw) {
  if (raw === null || raw === undefined) return { country: 'FR', years: {}, ignored: [] }
  if (!isPlain(raw)) return null
  const { country = 'FR', years = {}, ignored = [] } = raw
  if (!TAX_COUNTRIES.includes(country) || !isPlain(years) || !Array.isArray(ignored)) return null
  if (Object.keys(years).length > MAX_YEARS || ignored.length > MAX_IGNORED) return null
  const cleaned = {}
  for (const [year, value] of Object.entries(years)) {
    const entry = YEAR.test(year) ? cleanYear(value) : null
    if (!entry) return null
    if (Object.keys(entry).length) cleaned[year] = entry
  }
  if (!ignored.every((id) => typeof id === 'string' && id && id.length <= 400)) return null
  return { country, years: cleaned, ignored: [...new Set(ignored)] }
}

export const taxSetting = createProfileSetting({
  field: 'taxes',
  default: () => ({ country: 'FR', years: {}, ignored: [] }),
  validate: cleanTaxes,
})

/** Tes réglages (réactif). */
export const taxSettings = taxSetting.value
/** Dernière erreur d'enregistrement (message déjà traduit), sinon ''. */
export const taxError = taxSetting.error

/** Change des champs d'une année ; null retire la valeur. */
export function updateTaxYear(year, changes) {
  const { years } = taxSettings.value
  return taxSetting.set({ ...taxSettings.value, years: { ...years, [year]: { ...(years[year] ?? {}), ...changes } } })
}

/** Marque une baisse de quantité comme n'étant pas une vente, ou la recompte. */
export function setIgnored(id, ignore) {
  const others = taxSettings.value.ignored.filter((item) => item !== id)
  return taxSetting.set({ ...taxSettings.value, ignored: ignore ? [...others, id] : others })
}
