// Ta cible, en bas de Plan > Your plan (components/plan/PlanTarget.vue) : ta répartition cible à une date et l'écart avec
// aujourd'hui. Fonctions pures (testables sans navigateur), sauf les couleurs.
//
// Deux façons de régler la cible (`basis`) :
// - 'types'   : tes types d'actifs (colonne Asset : public equity, fiat…), comparés directement à ta feuille ;
// - 'classes' : les classes d'actifs des modèles (lib/models.js : actions, obligations longues, or…) ; ta feuille y est
//               rangée par type, et pour commodity par sous-type (gold → or, le reste → matières premières).
//
// Projection mois par mois, de la date des positions à la date de ton objectif, comme Projection > Scenarios
// (lib/projection.js) : le rendement annuel est réparti sur douze mois et chaque versement travaille dès son mois. Les
// mêmes montants, le même versement et le même rendement donnent la même somme sur les deux pages.
//
// Montants dans la devise d'affichage. En monnaie d'aujourd'hui : `rate` est le rendement réel ; en monnaie courante :
// `rate` est le rendement affiché, et `indexation` (l'inflation, en % par an) fait grandir le versement chaque mois. Les
// deux donnent la même somme, à la hausse des prix près (lib/plan.js).

import { findColumn, rowsOf, toLabel, toNumber } from './aggregate.js'
import { amountTable } from './amounts.js'
import { capitalize, formatDecimal } from './format.js'
import { CLASSES, modelColors } from './models.js'
import { ASSET_ORDER, CONTEXT, assignAssetColors } from './palette.js'
import { t } from '../i18n/index.js'

export const DEFAULT_YEAR = 2040
export const BASES = ['types', 'classes']

/** Catégorie « autres » du mode classes : ce qui n'entre dans aucune classe (objets, exotiques…). */
export const OTHER = 'other'

/** Écart toléré, en points de pourcentage, pour dire qu'une cible est atteinte. */
export const TOLERANCE = 0.5

const keyOf = (name) => String(name ?? '').trim().toLowerCase()

/** Classe des modèles d'une ligne de la feuille, d'après son type d'actif (et son sous-type pour commodity). */
export function classOfRow(type, subType = '') {
  const key = keyOf(type)
  const sub = keyOf(subType)
  if (key === 'public equity' || key === 'equity' || key === 'stock' || key === 'action' || key === 'actions') return 'equity'
  if (/bond|oblig/.test(key)) return 'bondsMid'
  if (key === 'fiat' || key === 'cash') return 'cash'
  if (key === 'commodity' || key === 'gold' || key === 'or') return key === 'commodity' && !/gold|\bor\b/.test(sub) ? 'commodities' : 'gold'
  if (key === 'real estate' || key === 'immobilier') return 'realEstate'
  if (key === 'managed futures') return 'trend'
  if (key === 'private equity') return 'privateEquity'
  if (key === 'crypto' || key === 'bitcoin' || key === 'btc') return 'crypto'
  return OTHER
}

/**
 * Ton patrimoine d'aujourd'hui par catégorie : { amounts: { catégorie: montant }, total, names: { catégorie: libellé } },
 * ou null (pas de table, colonnes Asset / Assets Master Currency absentes, rien de positif).
 * `mode` : 'gross' ou 'net' (bouton Brut / Net) ; en net, une catégorie négative compte pour 0.
 */
export function currentAmounts(portfolio, basis, mode = 'gross') {
  if (!portfolio) return null
  const asset = findColumn(portfolio.columns, ['Asset'])
  const value = findColumn(portfolio.columns, ['Assets Master Currency'])
  if (!asset || !value) return null
  const sub = findColumn(portfolio.columns, ['Sub Asset'])
  const amounts = {}
  const names = {}
  for (const row of rowsOf(amountTable(portfolio, mode))) {
    const amount = toNumber(row[value])
    if (!amount) continue
    const label = toLabel(row[asset], '')
    if (!label) continue
    const key = basis === 'classes' ? classOfRow(label, sub ? row[sub] : '') : keyOf(label)
    names[key] ??= label
    amounts[key] = (amounts[key] ?? 0) + amount
  }
  for (const key of Object.keys(amounts)) if (amounts[key] < 0) amounts[key] = 0
  const total = Object.values(amounts).reduce((sum, v) => sum + v, 0)
  return total > 0 ? { amounts, total, names } : null
}

/**
 * Catégories proposées : en mode types, les types habituels du site puis ceux de ta feuille ; en mode classes,
 * les classes des modèles puis « autres ». `held` : catégories présentes dans ta feuille.
 */
export function categories(basis, held = []) {
  if (basis === 'classes') return [...Object.keys(CLASSES), OTHER]
  const known = ASSET_ORDER.filter((name) => name !== 'depreciating')
  return [...known, ...held.filter((key) => !known.includes(key))]
}

/**
 * Libellé d'une catégorie : en mode classes, le nom de la classe des modèles (traduit) ; en mode types, le type d'actif
 * tel qu'écrit dans ta feuille (`names` de currentAmounts), avec une majuscule.
 */
export function categoryLabel(key, basis, names = {}) {
  if (basis === 'classes') return key === OTHER ? t('targetPage.other') : t(`modelsPage.classes.${key}`)
  return capitalize(names[key] ?? key)
}

/** Couleur de chaque catégorie : celles des classes des modèles, ou celles des types d'actifs (lib/palette.js). */
export function categoryColors(keys, basis) {
  if (basis === 'classes') return { ...modelColors().classes, [OTHER]: CONTEXT }
  const { colors } = assignAssetColors(keys)
  return Object.fromEntries(keys.map((key) => [key, colors.get(key)?.color ?? CONTEXT]))
}

/** Écart en points de pourcentage : « +8 pts », « −2,5 pts », « 0 pts » (sans signe sous 0,05 point). */
export function formatPoints(value) {
  const text = t('targetPage.points', { points: formatDecimal(Math.abs(Math.round(value * 10) / 10)) })
  return Math.abs(value) < 0.05 ? text : `${value > 0 ? '+' : '−'}${text}`
}

/**
 * Parts financières visées dans la base choisie : depreciating (véhicules…, d'usage par nature) n'y est pas, sauf s'il
 * est choisi en financier et détenu (`amounts` de currentAmounts) ; une ancienne part gardée est retirée au prochain réglage.
 */
export function financialShares(target, amounts = {}) {
  const all = target?.[target.basis] ?? {}
  if (target?.basis !== 'types' || (amounts?.depreciating ?? 0) > 0 || !('depreciating' in all)) return all
  return Object.fromEntries(Object.entries(all).filter(([key]) => key !== 'depreciating'))
}

/** Somme des pourcentages de la cible. */
export const targetSum = (shares) => Object.values(shares ?? {}).reduce((sum, v) => sum + (Number(v) || 0), 0)

/** Hausse annuelle par défaut des retraits (en %), quand rien n'est réglé. */
export const WITHDRAWAL_GROWTH = 3

/**
 * Versement et retrait d'une année. options : { monthly, monthlyEnd, withdrawal, withdrawalStart, withdrawalGrowth,
 * pension, pensionStart, fromYear } :
 * - versements : 12 × `monthly` chaque année jusqu'à `monthlyEnd` inclus (vide : sans fin) ; négatif (`drain`) : un
 *   retrait chaque mois, comme dans les autres projections (lib/projection.js) ;
 * - besoin (`need`) : `withdrawal` par an à partir de `withdrawalStart` (vide : l'année prochaine), qui augmente chaque
 *   année de `withdrawalGrowth` % (vide : WITHDRAWAL_GROWTH, 3 %) ;
 * - pension : à partir de l'année `pensionStart`, `pension` par an (dans les mêmes termes que `withdrawal`) couvre une
 *   part du besoin ; le retrait (`withdrawal`) est ce qui reste à prendre sur le patrimoine. `paid` : la pension versée,
 *   entière, même avant le début des retraits (elle n'est alors ni dépensée sur le patrimoine, ni placée).
 */
export function yearFlows(options, year) {
  const { monthly, monthlyEnd, withdrawal, withdrawalStart, withdrawalGrowth, pension = 0, pensionStart = null, fromYear } = options
  const flow = monthlyEnd == null || year <= monthlyEnd ? (Number(monthly) || 0) * 12 : 0
  const start = withdrawalStart ?? fromYear + 1
  const base = Math.max(0, Number(withdrawal) || 0)
  const growth = (1 + (withdrawalGrowth ?? WITHDRAWAL_GROWTH) / 100) ** (year - start)
  const need = base > 0 && year >= start ? base * growth : 0
  const paid = pensionStart != null && year >= pensionStart ? Math.max(0, Number(pension) || 0) * growth : 0
  const covered = Math.min(need, paid)
  return { contribution: Math.max(0, flow), drain: Math.max(0, -flow), need, pension: covered, paid, withdrawal: need - covered }
}

const monthIndex = (iso) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1

/**
 * Mois de la projection, rangés par ligne du plan : [{ year, months: [année civile de chaque mois] }]. Du mois qui suit
 * `start` (date des positions ; vide : fin de `fromYear`) à celui de `end` (date de l'objectif ; vide : fin de `toYear`).
 * La première ligne compte aussi les mois qui restent cette année ; la dernière s'arrête au mois de l'objectif.
 */
function projectionSteps({ fromYear, toYear, start = null, end = null }) {
  const first = monthIndex(start ?? `${fromYear}-12-31`)
  const last = monthIndex(end ?? `${toYear}-12-31`)
  const steps = new Map()
  for (let m = first + 1; m <= last; m++) {
    const calendar = Math.floor(m / 12)
    const year = Math.min(Math.floor(last / 12), Math.max(fromYear + 1, calendar))
    steps.set(year, [...(steps.get(year) ?? []), calendar])
  }
  return [...steps].map(([year, months]) => ({ year, months }))
}

/** Rendement d'un mois : `rate` (% par an) réparti sur douze mois, intérêts composés. */
const monthRate = (rate) => (1 + (Number(rate) || 0) / 100) ** (1 / 12)

/**
 * Les mois de la projection, avec leurs montants : [{ year, contribution, drain, need, pension, paid }] (projectionSteps,
 * yearFlows). Le versement suit les prix (`indexation`, % par an) et, en plus, augmente de
 * `monthlyGrowth` % chaque douzième mois ; avec `indexed`, le besoin et la pension sont en
 * monnaie d'aujourd'hui et les suivent aussi, mois après mois.
 */
export function monthlyFlows({ monthly = 0, monthlyGrowth = 0, monthlyEnd = null, indexation = 0, withdrawal = 0, withdrawalStart = null, withdrawalGrowth = null, pension = 0, pensionStart = null, indexed = false, fromYear, toYear, start = null, end = null }) {
  const options = { monthly, monthlyEnd, withdrawal, withdrawalStart, withdrawalGrowth, pension, pensionStart, fromYear }
  const index = monthRate(indexation)
  let prices = 1
  const list = []
  for (const { year, months } of projectionSteps({ fromYear, toYear, start, end })) {
    for (const calendar of months) {
      const flows = yearFlows(options, calendar)
      prices *= index
      const paidIn = prices * (1 + monthlyGrowth / 100) ** Math.floor(list.length / 12)
      const at = indexed ? prices : 1
      list.push({
        year,
        contribution: (flows.contribution / 12) * paidIn,
        drain: (flows.drain / 12) * paidIn,
        need: (flows.need / 12) * at,
        pension: (flows.pension / 12) * at,
        paid: (flows.paid / 12) * at,
      })
    }
  }
  return list
}

/**
 * Patrimoine total année par année, d'aujourd'hui (`fromYear`) à `toYear` (ou `end`). Chaque mois, dans cet ordre :
 * chaque actif grandit de son rendement (`mix` : [{ weight, share, rate }], part du patrimoine d'aujourd'hui, part des
 * versements et rendement annuel en % ; sans lui, tout au rendement `rate`), ce que la pension ne couvre pas du besoin
 * en sort, pris sur chaque actif selon son poids (jamais plus que le total), puis le versement y entre selon ses parts.
 * Renvoie [{ year, total, contributions, withdrawals, interest, withdrawal, contribution, need, pension, paid, shortfall }] :
 * `contributions`, `withdrawals` et `interest` cumulés depuis aujourd'hui (total = aujourd'hui + versements − retraits +
 * intérêts) ; les autres sont ceux de l'année (`shortfall` : ce qu'il aurait fallu prendre et qui manque).
 */
export function projectTotals({ today, rate = 0, mix = null, fromYear, toYear, ...rest }) {
  const flows = { ...rest, fromYear, toYear }
  const buckets = (mix?.length ? mix : [{ weight: 1, share: 1, rate }]).map((bucket) => ({ value: today * bucket.weight, share: bucket.share, growth: monthRate(bucket.rate) }))
  const empty = () => ({ total: today, contributions: 0, withdrawals: 0, interest: 0, withdrawal: 0, contribution: 0, need: 0, pension: 0, paid: 0, shortfall: 0 })
  const points = [{ year: fromYear, ...empty() }]
  let total = today
  let contributions = 0
  let withdrawals = 0
  let point = null
  for (const month of monthlyFlows(flows)) {
    if (point?.year !== month.year) {
      point = { year: month.year, ...empty() }
      points.push(point)
    }
    total = 0
    for (const bucket of buckets) {
      bucket.value *= bucket.growth
      total += bucket.value
    }
    const wanted = month.need - month.pension + month.drain
    const out = Math.min(wanted, Math.max(0, total))
    if (out > 0) for (const bucket of buckets) bucket.value -= (out * bucket.value) / total
    for (const bucket of buckets) bucket.value += month.contribution * bucket.share
    total = total - out + month.contribution
    contributions += month.contribution
    withdrawals += out
    point.withdrawal += out
    point.contribution += month.contribution
    point.need += month.need
    point.pension += month.pension
    point.paid += month.paid
    point.shortfall += wanted - out
    Object.assign(point, { total, contributions, withdrawals, interest: total - today - contributions + withdrawals })
  }
  return points
}

/**
 * Somme finale et montants visés à la date cible : le total d'aujourd'hui projeté jusqu'à `toYear` (versements
 * mensuels et rendement annuel moyen `rate` ; projectTotals), puis pour chaque catégorie
 * cible % × somme finale, et la différence avec le montant d'aujourd'hui (+ à investir, − à vendre).
 * Renvoie { finalTotal, added, withdrawn, interest, path, rows: { catégorie: { today, wanted, diff } } } ; `path` :
 * projectTotals ; la somme des `diff` vaut `added` − `withdrawn` + `interest`. Autres options : celles de projectTotals
 * (monthly, monthlyEnd, rate, withdrawal, withdrawalStart, withdrawalGrowth, start, end).
 */
export function targetAmounts({ amounts, target, fromYear, toYear, ...flows }) {
  const keys = [...new Set([...Object.keys(amounts), ...Object.keys(target)])]
  const today = keys.reduce((sum, key) => sum + (amounts[key] ?? 0), 0)
  const path = projectTotals({ today, ...flows, fromYear, toYear: Math.max(fromYear, toYear) })
  const last = path[path.length - 1]
  const finalTotal = last.total
  const rows = Object.fromEntries(
    keys.map((key) => {
      const wanted = ((Number(target[key]) || 0) / 100) * finalTotal
      return [key, { today: amounts[key] ?? 0, wanted, diff: wanted - (amounts[key] ?? 0) }]
    }),
  )
  return { finalTotal, added: last.contributions, withdrawn: last.withdrawals, interest: last.interest, path, rows }
}

/**
 * Aujourd'hui et à l'année visée : patrimoine financier (les anneaux, ce que la cible répartit), patrimoine d'usage
 * (résidence, voiture… : `usageTarget`, le montant d'usage visé ajusté de l'inflation, sinon sa valeur d'aujourd'hui)
 * et total.
 * Renvoie { today: { financial, usage, total }, target } ; `target` est null sans somme finale (`financialTarget`).
 */
export function wealthSides({ financialToday, financialTarget = null, usage = 0, usageTarget = null }) {
  const side = (financial, amount) => ({ financial, usage: amount, total: financial + amount })
  return {
    today: side(financialToday, usage),
    target: financialTarget === null ? null : side(financialTarget, usageTarget ?? usage),
  }
}

/**
 * Patrimoine d'usage visé : pour chaque type d'actif, le montant visé en monnaie d'aujourd'hui (`targets` ; absent :
 * celui d'aujourd'hui), puis ce montant ajusté de l'inflation (`inflation`, % par an ; vide : aucune) de `fromYear` à
 * `toYear`. Pas de versements : ils ne vont qu'au financier.
 * Renvoie { year, factor, today, wanted, inflated, rows: { type: { today, wanted, set, diff, inflated } } } (diff =
 * visé − aujourd'hui, en monnaie d'aujourd'hui ; set : montant saisi).
 */
export function usageGoal({ amounts, targets = {}, inflation = null, fromYear, toYear }) {
  const keys = [...new Set([...Object.keys(amounts), ...Object.keys(targets)])]
  const factor = (1 + (Number(inflation) || 0) / 100) ** Math.max(0, toYear - fromYear)
  const rows = Object.fromEntries(
    keys.map((key) => {
      const today = amounts[key] ?? 0
      const set = typeof targets[key] === 'number'
      const wanted = set ? targets[key] : today
      return [key, { today, wanted, set, diff: wanted - today, inflated: wanted * factor }]
    }),
  )
  const sum = (field) => keys.reduce((total, key) => total + rows[key][field], 0)
  return { year: toYear, factor, today: sum('today'), wanted: sum('wanted'), inflated: sum('inflated'), rows }
}
