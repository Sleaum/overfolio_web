// Formatage des montants, pourcentages et dates, dans la langue active (i18n/index.js). Rien que de l'Intl.
// Les formateurs sont créés à la demande pour chaque langue, puis gardés. Comme ils lisent la langue active,
// un graphique ou un calcul qui les appelle est refait automatiquement au changement de langue.

import { intlLocale, locale, t } from '../i18n/index.js'
import { isoToTimestamp, toIsoDate } from './dates.js'
import { displayCurrency } from './displayCurrency.js'
import { MASK, privacyMode } from './privacy.js'

const NBSP = '\u00a0'

const cache = new Map()
/** Formateur Intl de la langue active, pour un réglage donné (créé une fois par langue). */
function intl(Kind, name, options) {
  const tag = intlLocale()
  const key = `${tag}|${name}`
  if (!cache.has(key)) cache.set(key, new Kind(tag, options))
  return cache.get(key)
}
const number = (name, options) => intl(Intl.NumberFormat, name, options)
const date = (name, options) => intl(Intl.DateTimeFormat, name, { timeZone: 'UTC', ...options })

const currencyFormat = (code) => number(`currency-${code}`, { style: 'currency', currency: code, maximumFractionDigits: 0 })
const currencyCompact = (code) =>
  number(`currencyCompact-${code}`, { style: 'currency', currency: code, notation: 'compact', maximumFractionDigits: 1 })
const euroFormat = () => currencyFormat('EUR')
const oneDecimal = () => number('oneDecimal', { maximumFractionDigits: 1 })
const twoDecimals = () => number('twoDecimals', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const integer = () => number('integer', { maximumFractionDigits: 0 })
const percentFormat = () => number('percent', { style: 'percent', maximumFractionDigits: 1 })
const percentTwo = () => number('percentTwo', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const cellDecimal = () => number('cellDecimal', { maximumFractionDigits: 4 })
const cellSmall = () => number('cellSmall', { maximumFractionDigits: 8 })

const longDate = () => date('long', { day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = () => date('short', { day: 'numeric', month: 'short', year: 'numeric' })
const numericDate = () => date('numeric', { day: '2-digit', month: '2-digit', year: 'numeric' })
const dayMonth = () => date('dayMonth', { day: 'numeric', month: 'short' })
const monthYear = () => date('monthYear', { month: 'short', year: 'numeric' })
const monthYearTiny = () => date('monthYearTiny', { month: 'short', year: '2-digit' })
const monthShort = () => date('monthShort', { month: 'short' })
// Heure du navigateur (pas UTC) : c'est l'heure de la synchronisation
const dateAndTime = () => intl(Intl.DateTimeFormat, 'dateAndTime', { dateStyle: 'long', timeStyle: 'short' })

/** 12345.6 -> "12 346 €" (espaces insécables). Toujours en euros : données fictives de la page de présentation. */
export function euro(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '–'
  return euroFormat().format(Math.abs(n) < 0.5 ? 0 : n) // évite "-0 €"
}

/**
 * Montant dans la devise d'affichage (menu de l'en-tête, lib/displayCurrency.js) : 12345.6 -> "12 346 €",
 * "12 346 THB", "฿12,346"… Les tables arrivent déjà converties par le serveur : seule l'écriture change ici.
 */
export function formatAmount(value) {
  return money(value, displayCurrency.value)
}

/** Symbole de la devise d'affichage dans la langue active : "€", "$US", "THB"… */
export function currencySymbol(code = displayCurrency.value) {
  try {
    return currencyFormat(code).formatToParts(0).find((part) => part.type === 'currency')?.value ?? code
  } catch {
    return code
  }
}

/** Nom de la devise d'affichage dans une phrase (« en euros », « en THB ») : « euros » traduit, sinon le code. */
export function currencyLabel(code = displayCurrency.value) {
  return code === 'EUR' ? t('displayCurrency.euros') : code
}

/**
 * Montant masqué (bouton Privacy) : les chiffres sont remplacés, le symbole reste à sa place dans la langue active
 * ("••••• €", "€•••••", "฿•••••"). Le signe aussi disparaît : une perte ne se devine pas.
 */
function maskedMoney(code) {
  try {
    const parts = currencyFormat(code).formatToParts(1)
    const symbol = parts.find((part) => part.type === 'currency')?.value ?? code
    const before = parts.findIndex((part) => part.type === 'currency') < parts.findIndex((part) => part.type === 'integer')
    const space = parts.find((part) => part.type === 'literal')?.value ?? ''
    return before ? `${symbol}${space}${MASK}` : `${MASK}${space}${symbol}`
  } catch {
    return `${MASK} ${code}`
  }
}

/** 12345 -> "12 345 CHF" / "12 345 $US" selon la devise ; devise inconnue : le code après le nombre. */
export function money(value, code) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '–'
  if (privacyMode.value) return maskedMoney(code)
  let format = null
  try {
    format = currencyFormat(code)
  } catch {
    format = null // code de devise inconnu d'Intl
  }
  const rounded = Math.abs(n) < 0.5 ? 0 : n
  return format ? format.format(rounded) : `${Math.round(rounded)} ${code}`
}

/** Étiquette d'axe sans symbole monétaire : 150000 -> "150 k". */
export function compactNumber(value) {
  const n = Number(value)
  if (privacyMode.value && Number.isFinite(n)) return MASK
  return Number.isFinite(n) ? number('compact', { notation: 'compact', maximumFractionDigits: 1 }).format(n) : ''
}

/** Fraction -> "23,4 %". */
export function percent(fraction) {
  const n = Number(fraction)
  return Number.isFinite(n) ? percentFormat().format(n) : '–'
}

/** Graduation d'axe déjà en points de pourcentage : 20 -> "20 %" (français), "20%" (anglais)… */
export function axisPercent(points) {
  const n = Number(points)
  return Number.isFinite(n) ? number('axisPercent', { style: 'percent', maximumFractionDigits: 1 }).format(n / 100) : ''
}

/** Fraction -> "23,45 %" (deux décimales). */
export function percentPrecise(fraction) {
  const n = Number(fraction)
  return Number.isFinite(n) ? percentTwo().format(n) : '–'
}

const MINUS = '\u2212' // vrai signe moins (−), plus lisible qu'un trait d'union

/**
 * Variation en pourcentage, toujours signée : 0.0304 -> "+3,0 %", -0.0012 -> "−0,12 %". Une décimale, deux sous 1 %
 * (une variation d'un jour), le vrai signe moins. Règle de la charte : une seule écriture des variations sur le site.
 */
export function formatChange(fraction) {
  const n = fraction === null || fraction === undefined || fraction === '' ? NaN : Number(fraction)
  if (!Number.isFinite(n)) return '–'
  const abs = Math.abs(n)
  const digits = abs > 0 && abs < 0.01 ? 2 : 1
  const text = number(`change${digits}`, { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(abs)
  if (abs * 10 ** (digits + 2) < 0.5) return text // arrondi à zéro : pas de signe
  return `${n > 0 ? '+' : MINUS}${text}`
}

/**
 * Écart en montant, toujours signé : 1234 -> "+1 234 €", -567 -> "−567 €". Masqué par Privacy comme tout montant
 * (le signe disparaît aussi). Un écart arrondi à zéro n'a pas de signe.
 */
export function formatAmountChange(value) {
  const n = value === null || value === undefined || value === '' ? NaN : Number(value)
  if (!Number.isFinite(n)) return '–'
  const text = formatAmount(Math.abs(n))
  if (privacyMode.value || Math.abs(n) < 0.5) return text
  return `${n > 0 ? '+' : MINUS}${text}`
}

/** 7.5 -> "7,5" ; 20 -> "20" (une décimale au plus, langue active). */
export function formatDecimal(value) {
  const n = Number(value)
  return Number.isFinite(n) ? oneDecimal().format(n) : '–'
}

/** Nombre de parts d'une ligne : 12 -> "12", 0.12345 -> "0,1235" (quatre décimales au plus). Visible avec Privacy. */
export function formatQuantity(value) {
  const n = Number(value)
  return Number.isFinite(n) ? cellDecimal().format(n) : '–'
}

/** 0.456 -> "0,46" (toujours deux décimales : corrélations de Risk > Parametric). */
export function formatDecimal2(value) {
  const n = Number(value)
  return Number.isFinite(n) ? twoDecimals().format(n) : '–'
}

/** 5000 -> "5 000" (séparateurs de la langue active). */
export function formatNumber(value) {
  const n = Number(value)
  return Number.isFinite(n) ? integer().format(n) : '–'
}

/**
 * Quantité d'un actif qui vaut tout ton patrimoine (« 78 » onces d'or) : elle dirait ce que tu possèdes, donc masquée
 * par le bouton Privacy, comme un montant. D'autant plus de décimales que la quantité est petite.
 */
export function formatWealthQuantity(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return '–'
  if (privacyMode.value) return MASK
  const digits = Math.abs(n) >= 100 ? 0 : Math.abs(n) >= 10 ? 1 : Math.abs(n) >= 0.1 ? 2 : 4
  return number(`quantity${digits}`, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)
}

/**
 * Étiquettes d'un axe de montants : en entier sous 10 000 (0 / 2 000 / 4 000 €),
 * en compact au-delà (0 / 10 k€ / 20 k€ ; €10K en anglais), un seul style par axe.
 * `code` : devise de l'axe ; par défaut celle d'affichage (la page de présentation passe 'EUR').
 */
export function axisAmountFormatter(maxValue, code = displayCurrency.value, { mask = true } = {}) {
  const compact = Math.abs(Number(maxValue)) >= 10_000
  return (value) => {
    const n = Number(value)
    if (!Number.isFinite(n)) return ''
    if (mask && privacyMode.value) return n === 0 ? '0' : MASK // BaseChart redessine au changement du bouton Privacy
    try {
      if (!compact) return currencyFormat(code).format(n)
      // Français et euro : écriture habituelle « 12,5 k€ » ; sinon forme compacte d'Intl (« 12,5 k THB », « €10K »)
      if (locale.value !== 'fr' || code !== 'EUR') return currencyCompact(code).format(n)
    } catch {
      return `${compactNumber(n)} ${code}` // code de devise inconnu d'Intl
    }
    const abs = Math.abs(n)
    if (abs >= 1_000_000) return `${oneDecimal().format(n / 1_000_000)}${NBSP}M€`
    if (abs >= 1_000) return `${oneDecimal().format(n / 1_000)}${NBSP}k€`
    return `${integer().format(n)}${NBSP}€`
  }
}

/** Axe de montants toujours en euros (page de présentation). */
export const axisEuroFormatter = (maxValue) => axisAmountFormatter(maxValue, 'EUR', { mask: false }) // données fictives : jamais masquées

/** Valeur "AAAA-MM-JJ" ou millisecondes UTC -> Date, ou null. */
function asDate(value) {
  if (typeof value === 'number') return new Date(value)
  const iso = toIsoDate(value)
  return iso ? new Date(isoToTimestamp(iso)) : null
}

// "1 octobre" -> "1er octobre" : usage français pour le premier du mois (seulement en français)
const premier = (text) => (locale.value === 'fr' ? text.replace(/^1(?=[\s\u00a0])/, '1er') : text)

function withDate(formatter, fallback = '') {
  return (value) => {
    const when = asDate(value)
    return when ? premier(formatter().format(when)) : fallback
  }
}

export const formatDateLong = withDate(longDate)      // 14 novembre 2026
export const formatDateShort = withDate(shortDate)    // 14 nov. 2026
export const formatDateNumeric = withDate(numericDate) // 14/11/2026
export const formatDayMonth = withDate(dayMonth)      // 14 nov.
export const formatMonthYear = withDate(monthYear)    // nov. 2026
export const formatMonthYearTiny = withDate(monthYearTiny) // nov. 26
export const formatMonthShort = withDate(monthShort) // nov.

/** "AAAA-MM" -> "nov. 2026". */
export function formatMonthKey(key) {
  return formatMonthYear(`${key}-01`)
}

/** "AAAA-MM" -> "nov. 26" (étiquette d'axe). */
export function formatMonthKeyTiny(key) {
  return formatMonthYearTiny(`${key}-01`)
}

/** Horodatage ISO (avec fuseau) -> "15 novembre 2026 à 14:32", dans l'heure du navigateur. */
export function formatDateTime(isoDateTime) {
  const date = new Date(isoDateTime)
  return Number.isNaN(date.getTime()) ? '' : premier(dateAndTime().format(date))
}

/** "public equity" -> "Public equity". */
/** Nom d'un pays dans la langue active, d'après son code ISO à 2 lettres (« US » -> « États-Unis »). */
export function countryName(code) {
  try {
    return new Intl.DisplayNames([intlLocale()], { type: 'region' }).of(code) ?? code
  } catch {
    return code
  }
}

export function capitalize(text) {
  const s = String(text ?? '').trim()
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s
}

/** Échappe le HTML : les noms viennent de la feuille, ils vont dans des infobulles HTML. */
export function esc(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Une cellule du tableau brut : nombres dans la langue active, dates de série lisibles. */
export function formatCell(value, column = '') {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return ''
    if (/date/i.test(column)) {
      const iso = toIsoDate(value)
      if (iso) return numericDate().format(new Date(isoToTimestamp(iso)))
    }
    if (Number.isInteger(value)) return integer().format(value)
    return (Math.abs(value) >= 1 ? cellDecimal() : cellSmall()).format(value)
  }
  if (typeof value === 'boolean') return value ? t('common.yes') : t('common.no')
  return String(value)
}
