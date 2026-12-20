// Rubrique Macro (views/MacroLayout.vue) : indicateurs macroéconomiques publics (OCDE, BRI…), lus par
// GET /api/macro/ (backend/macro : relus chez la source au plus une fois par jour, communs à tous les comptes).
// Ici : les zones suivies (ordre, couleur, tracé), le chargement des séries (gardées pour la visite : une page déjà
// vue ne redemande rien), la période affichée (préférence « macroBoard ») et les petits calculs (dernière valeur,
// valeur un an plus tôt, écart entre deux séries).
// Valeurs telles que la source les publie : taux et variations en points de pourcentage (4.25 = 4,25 %).

import { reactive, ref } from 'vue'
import { t } from '../i18n/index.js'
import { getMacro, getMacroMarkets } from './api.js'
import { formatDateShort, formatDecimal2, formatMonthYear, percentPrecise } from './format.js'
import { blues } from './palette.js'
import { readPreference, writePreference } from './preferences.js'

/** Zones suivies, dans l'ordre des légendes et des tableaux. */
export const ZONES = ['EA', 'FR', 'US', 'CN', 'TH']

const SHADES = blues(ZONES.length)
/** Couleur de chaque zone : une nuance de bleu (lib/palette.js), toujours la même d'un graphique à l'autre. */
export const ZONE_COLORS = Object.fromEntries(ZONES.map((zone, i) => [zone, SHADES[i]]))
/** Tracé de chaque zone (lineStyle.type d'ECharts), pour les distinguer sans la couleur ; la légende le reprend. */
export const ZONE_DASHES = { EA: 'solid', FR: [10, 4, 2, 4], US: 'dashed', CN: 'dotted', TH: [16, 5] }

/** Libellé d'une période selon la fréquence de la série : « oct. 2026 », « T3 2026 », « 2026 », « 18 déc. 2026 » (jour). */
export function periodLabel(period, freq = 'M') {
  if (freq === 'D') return formatDateShort(period)
  const [year, month] = period.split('-').map(Number)
  if (freq === 'A') return String(year)
  if (freq === 'Q') return t('macroBoard.quarter', { quarter: Math.floor((month - 1) / 3) + 1, year })
  return formatMonthYear(period)
}

// ---- Période affichée

/** Périodes proposées : années remontées depuis aujourd'hui (null : tout l'historique, depuis 2000). */
export const SPANS = { '5y': 5, '10y': 10, all: null }
const DEFAULT_SPAN = '10y'

function readSpan() {
  const value = readPreference('macroBoard')
  return value && value in SPANS ? value : DEFAULT_SPAN
}

/** Période choisie, la même pour toutes les pages de Macro (préférence du navigateur « macroBoard »). */
export const span = ref(readSpan())

export function setSpan(value) {
  if (!(value in SPANS)) return
  span.value = value
  writePreference('macroBoard', value)
}

/** Première période affichée ("AAAA-MM-JJ") pour la période `value`, ou '' (tout). */
export function spanStart(value = span.value, today = new Date()) {
  const years = SPANS[value]
  if (!years) return ''
  return `${today.getFullYear() - years}-${String(today.getMonth() + 1).padStart(2, '0')}-01`
}

/** Points [[période, valeur]] depuis `start` ("AAAA-MM-JJ" ; '' : tous). */
export const since = (points, start) => (start ? (points ?? []).filter(([period]) => period >= start) : (points ?? []))

// ---- Chargement

const cache = reactive({ series: {}, sources: {}, error: '' })
const pending = new Map()

async function fetchSeries(keys) {
  const body = await getMacro(keys)
  Object.assign(cache.series, body.series ?? {})
  Object.assign(cache.sources, body.sources ?? {})
  if (body.error) cache.error = body.error
}

/**
 * Charge les séries `keys` (celles déjà reçues pendant la visite ne sont pas redemandées). Renvoie un état réactif :
 * { status: 'loading' | 'ready' | 'error', message, series: { clé: { freq, source, points: { zone: [[période, valeur]] } } },
 * sources: { code: { name, url, updated } }, warning: code d'erreur de la source (valeurs en base utilisées) }.
 */
export function useMacroSeries(keys) {
  const state = reactive({ status: 'loading', message: '', series: cache.series, sources: cache.sources, warning: '' })
  async function load() {
    const missing = keys.filter((key) => !(key in cache.series))
    state.status = 'loading'
    try {
      if (missing.length) {
        const id = missing.join(',')
        if (!pending.has(id)) pending.set(id, fetchSeries(missing).finally(() => pending.delete(id)))
        await pending.get(id)
      }
      state.warning = cache.error
      state.status = 'ready'
    } catch (error) {
      state.message = error instanceof Error ? error.message : String(error)
      state.status = 'error'
    }
  }
  load()
  return Object.assign(state, { reload: load })
}

/** Oublie les séries reçues (tests). */
export function clearMacroCache() {
  for (const key of Object.keys(cache.series)) delete cache.series[key]
  for (const key of Object.keys(cache.sources)) delete cache.sources[key]
  cache.error = ''
}

/**
 * Marchés de la page Markets (GET /api/macro/markets/), gardés pour la visite comme les séries : { status, message,
 * markets, warning, reload }.
 */
let marketsCache = null
export function useMacroMarkets() {
  const state = reactive({ status: 'loading', message: '', markets: [], warning: '' })
  async function load() {
    state.status = 'loading'
    try {
      marketsCache ??= getMacroMarkets().catch((error) => {
        marketsCache = null
        throw error
      })
      const body = await marketsCache
      state.markets = body.markets ?? []
      state.warning = body.error ?? ''
      state.status = 'ready'
    } catch (error) {
      state.message = error instanceof Error ? error.message : String(error)
      state.status = 'error'
    }
  }
  load()
  // Source citée en bas de la page (son nom : macroBoard.sourceNames.yahoo)
  return Object.assign(state, { reload: load, sources: { yahoo: { url: 'https://finance.yahoo.com/' } } })
}

// ---- Calculs

/** Dernier point [période, valeur], ou null. */
export const latestPoint = (points) => (points?.length ? points[points.length - 1] : null)

/** Période "AAAA-MM-JJ" décalée de `months` mois (négatif : plus tôt). */
export function shiftPeriod(period, months) {
  const [year, month] = period.split('-').map(Number)
  const index = year * 12 + (month - 1) + months
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}-01`
}

/** Valeur de la période `period`, ou null. */
export function valueAt(points, period) {
  const found = (points ?? []).find(([p]) => p === period)
  return found ? found[1] : null
}

/** Variation sur un an de la dernière valeur (en points) : { period, value, change } ou null s'il manque l'une des deux. */
export function yearChange(points) {
  const last = latestPoint(points)
  if (!last) return null
  const before = valueAt(points, shiftPeriod(last[0], -12))
  return { period: last[0], value: last[1], change: before === null ? null : last[1] - before }
}

/** Écart a − b, période par période (seulement celles où les deux ont une valeur). */
export function spreadPoints(a, b) {
  const other = new Map(b ?? [])
  return (a ?? []).filter(([period]) => other.has(period)).map(([period, value]) => [period, value - other.get(period)])
}

/** Seuil de la règle de Sahm, en points : au-dessus, une récession a presque toujours déjà commencé (États-Unis). */
export const SAHM_THRESHOLD = 0.5

/**
 * Règle de Sahm, mois par mois : moyenne du chômage sur 3 mois, moins la plus basse de ces moyennes sur les 12 mois
 * d'avant. `points` : chômage mensuel. Un mois qui manque coupe le calcul : il reprend 15 mois plus tard.
 */
export function sahmPoints(points) {
  const out = []
  const averages = [] // [période, moyenne sur 3 mois] des mois qui se suivent
  for (let i = 0; i < (points?.length ?? 0); i += 1) {
    if (i > 0 && shiftPeriod(points[i - 1][0], 1) !== points[i][0]) averages.length = 0
    const window = points.slice(Math.max(0, i - 2), i + 1)
    const follows = window.length === 3 && shiftPeriod(window[0][0], 2) === points[i][0]
    if (!follows) continue
    averages.push([points[i][0], window.reduce((sum, [, value]) => sum + value, 0) / 3])
    if (averages.length > 12) {
      const before = averages.slice(-13, -1).map(([, value]) => value)
      out.push([points[i][0], averages[averages.length - 1][1] - Math.min(...before)])
    }
  }
  return out
}

/**
 * Phase du cycle d'après l'indicateur avancé de l'OCDE (centré sur 100, sa tendance de long terme), comme l'OCDE la
 * lit : au-dessus de 100 et en hausse, expansion ; au-dessus et en baisse, ralentissement ; en dessous et en baisse,
 * contraction ; en dessous et en hausse, reprise. Sens : la variation sur un mois (stable : compte comme une hausse).
 * { phase, period, value, change } ou null avec moins de deux mois.
 */
export function cyclePhase(points) {
  if (!points || points.length < 2) return null
  const [period, value] = points[points.length - 1]
  const change = value - points[points.length - 2][1]
  const rising = change >= 0
  const phase = value >= 100 ? (rising ? 'expansion' : 'slowdown') : rising ? 'recovery' : 'contraction'
  return { phase, period, value, change }
}

/**
 * Trajectoire récente de l'indicateur avancé pour l'horloge du cycle : les `months` derniers mois,
 * [[écart à 100, variation sur un mois, période], …] (le plus ancien d'abord).
 */
export function cycleTrail(points, months = 6) {
  const out = []
  for (let i = Math.max(1, (points?.length ?? 0) - months); i < (points?.length ?? 0); i += 1) {
    out.push([points[i][1] - 100, points[i][1] - points[i - 1][1], points[i][0]])
  }
  return out
}

/** Dernier changement de valeur (un taux directeur qui bouge) : { period, from, to } ou null s'il n'a jamais bougé. */
export function lastMove(points) {
  for (let i = (points?.length ?? 0) - 1; i > 0; i -= 1) {
    if (Math.abs(points[i][1] - points[i - 1][1]) > 1e-9) return { period: points[i][0], from: points[i - 1][1], to: points[i][1] }
  }
  return null
}

/** Phase du mois d'avant et de ce mois : { period, before, now } si la phase vient de changer, sinon null. */
export function phaseChange(points) {
  const now = cyclePhase(points)
  const before = cyclePhase(points?.slice(0, -1))
  return now && before && now.phase !== before.phase ? { period: now.period, before: before.phase, now: now.phase } : null
}

/** Phases du cycle, dans l'ordre où elles se suivent. */
export const PHASES = ['expansion', 'slowdown', 'contraction', 'recovery']

/**
 * Baromètre de récession d'une zone : quatre signaux, chacun allumé (true), éteint (false) ou inconnu (null) :
 * indicateur avancé sous 100 et en baisse, règle de Sahm à 0,5 point ou plus, courbe des taux inversée (10 ans sous
 * 3 mois), confiance des ménages sous 100. `level` : 'calm' (aucun), 'watch' (un), 'alert' (deux ou plus).
 */
export function recessionSignals({ cli = [], unemployment = [], rate10 = [], rate3 = [], consumer = [] }) {
  const phase = cyclePhase(cli)
  const sahm = latestPoint(sahmPoints(unemployment))
  const slope = latestPoint(spreadPoints(rate10, rate3))
  const mood = latestPoint(consumer)
  const signals = [
    { key: 'cli', on: phase ? phase.phase === 'contraction' : null },
    { key: 'sahm', on: sahm ? sahm[1] >= SAHM_THRESHOLD : null },
    { key: 'curve', on: slope ? slope[1] < 0 : null },
    { key: 'consumer', on: mood ? mood[1] < 100 : null },
  ]
  const count = signals.filter((signal) => signal.on).length
  const known = signals.filter((signal) => signal.on !== null).length
  return { signals, count, known, level: count >= 2 ? 'alert' : count === 1 ? 'watch' : 'calm' }
}

/** Jour "AAAA-MM-JJ" décalé de `days` jours. */
function shiftDay(day, days) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/**
 * Repères d'un marché d'après ses clôtures (`daily` : les 400 derniers jours, `weekly` : une par semaine depuis 2000) :
 * { day, value, change1y, trend (écart à la moyenne des 200 dernières séances), drawdown (écart au plus haut connu),
 * low, high, position (place entre le plus bas et le plus haut d'un an, de 0 à 1) }, fractions ; null sans cours.
 */
export function marketStats({ daily = [], weekly = [] }) {
  const last = latestPoint(daily) ?? latestPoint(weekly)
  if (!last) return null
  const [day, value] = last
  const yearAgo = shiftDay(day, -365)
  const before = [...daily, ...weekly].filter(([d]) => d <= yearAgo).sort(([a], [b]) => (a < b ? -1 : 1)).pop()
  const recent = daily.length >= 200 ? daily.slice(-200) : null
  const average = recent ? recent.reduce((sum, [, close]) => sum + close, 0) / recent.length : null
  const peak = Math.max(...daily.map(([, close]) => close), ...weekly.map(([, close]) => close))
  const year = daily.filter(([d]) => d > yearAgo).map(([, close]) => close)
  const low = year.length ? Math.min(...year) : null
  const high = year.length ? Math.max(...year) : null
  return {
    day,
    value,
    change1y: before ? value / before[1] - 1 : null,
    trend: average ? value / average - 1 : null,
    drawdown: peak > 0 ? value / peak - 1 : null,
    low,
    high,
    position: high !== null && high > low ? (value - low) / (high - low) : null,
  }
}

/** Part des semaines depuis 2000 où la valeur était plus basse qu'aujourd'hui (VIX : plus calme), de 0 à 1 ; null sans historique. */
export function shareBelow(value, weekly) {
  return weekly?.length ? weekly.filter(([, close]) => close < value).length / weekly.length : null
}

/** Humeur du marché d'après le VIX : calme sous 15, normale sous 25, tendue sous 35, panique au-delà. */
export const vixMood = (vix) => (vix < 15 ? 'calm' : vix < 25 ? 'normal' : vix < 35 ? 'stress' : 'panic')

/** Clôtures depuis `start` ("AAAA-MM-JJ", '' : toutes), ramenées à 100 au premier point. */
export function rebased(points, start) {
  const kept = since(points, start)
  const base = kept[0]?.[1]
  return base > 0 ? kept.map(([day, close]) => [day, (close / base) * 100]) : []
}

/** Moyenne des `count` dernières valeurs, ou null s'il y en a moins. */
export function averageOfLast(points, count) {
  if (!points || points.length < count) return null
  return points.slice(-count).reduce((sum, [, value]) => sum + value, 0) / count
}

/** Zone d'une devise (celle d'affichage) : l'inflation qui ronge ton argent. Une autre devise : la zone euro. */
const CURRENCY_ZONES = { EUR: 'EA', USD: 'US', CNY: 'CN', THB: 'TH' }
export const zoneOfCurrency = (code) => CURRENCY_ZONES[code] ?? 'EA'

/** Années pour que les prix doublent à `rate` % par an ; null sans hausse. */
export const doublingYears = (rate) => (rate > 0 ? Math.log(2) / Math.log(1 + rate / 100) : null)

// ---- Écriture

const MINUS = '\u2212'

/** Valeur en points de pourcentage -> « 4,25 % » (deux décimales), ou « – ». */
export const formatRate = (value) => (value === null || value === undefined ? '–' : percentPrecise(value / 100))

/** Variation en points de pourcentage, toujours signée : « +0,25 pt », « −1,50 pt », « 0,00 pt » ; « – » sans valeur. */
export function formatPoints(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '–'
  const rounded = Math.round(value * 100) / 100
  const sign = rounded > 0 ? '+' : rounded < 0 ? MINUS : ''
  return t('macroBoard.points', { value: `${sign}${formatDecimal2(Math.abs(rounded))}` })
}
