// Page Plan > Allocation (/plan/allocation) : ta répartition cible à une date, l'écart avec aujourd'hui, et le plan
// d'actions année par année pour l'atteindre. Fonctions pures (testables sans navigateur), sauf les couleurs.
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
// Plan (« versements puis ventes ») : chaque mois, le versement va d'abord aux catégories en dessous de leur cible, au
// prorata de ce qui leur manque ; s'il en reste, il est réparti selon la cible. Le plan les montre par année. Rien n'est
// vendu avant le dernier mois ; si la cible n'est pas atteinte à ce moment-là, le plan vend ce qui dépasse et rachète ce
// qui manque. Montants dans la devise d'affichage. En monnaie d'aujourd'hui : `rate` est le rendement réel ; en monnaie
// courante : `rate` est le rendement affiché, et `indexation` (l'inflation, en % par an) fait grandir le versement chaque
// mois. Les deux donnent la même somme, à la hausse des prix près (lib/plan.js).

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
 * Écart entre ta répartition d'aujourd'hui (`current` : currentAmounts) et la cible (`shares` : % par catégorie),
 * pour Snapshot : ce qu'il faudrait déplacer **aujourd'hui** pour avoir pile la répartition visée, sans versement ni
 * rendement (Target, lui, vise l'année de la cible avec tes versements : targetAmounts).
 * Renvoie { rows, toMove, total, reached } ; chaque ligne { key, amount, today, target, gap, move } : parts en points
 * de %, `gap` = cible − aujourd'hui (comme le tableau de Target : + il en manque), `move` = cible % × total − montant
 * (+ à renforcer, − à alléger). Lignes du plus grand écart au plus petit ; une catégorie absente et sans cible est
 * écartée. `toMove` : somme des renforcements (autant à alléger ailleurs) ; `reached` : tous les écarts dans TOLERANCE.
 */
export function gapToday(current, shares) {
  const keys = [...new Set([...Object.keys(current.amounts), ...Object.keys(shares ?? {})])]
  const all = keys.map((key) => {
    const amount = current.amounts[key] ?? 0
    const today = (amount / current.total) * 100
    const target = Number(shares?.[key]) || 0
    return { key, amount, today, target, gap: target - today, move: (target / 100) * current.total - amount }
  })
  const rows = all.filter((row) => row.today > 0.05 || row.target > 0).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))
  return {
    rows,
    toMove: all.reduce((sum, row) => sum + Math.max(0, row.move), 0),
    total: current.total,
    reached: rows.every((row) => Math.abs(row.gap) <= TOLERANCE),
  }
}

/** Somme des pourcentages de la cible. */
export const targetSum = (shares) => Object.values(shares ?? {}).reduce((sum, v) => sum + (Number(v) || 0), 0)

/** Part de chaque catégorie dans des montants : { catégorie: fraction }. */
export function sharesOf(amounts) {
  const total = Object.values(amounts).reduce((sum, v) => sum + v, 0)
  return Object.fromEntries(Object.entries(amounts).map(([key, v]) => [key, total > 0 ? v / total : 0]))
}

/** Plus grand écart entre des montants et la cible, en points de pourcentage. */
export function maxGap(amounts, target, keys) {
  const shares = sharesOf(amounts)
  return Math.max(0, ...keys.map((key) => Math.abs((shares[key] ?? 0) * 100 - (target[key] ?? 0))))
}

/** Hausse annuelle par défaut des retraits (en %), quand rien n'est réglé. */
export const WITHDRAWAL_GROWTH = 3

/**
 * Versement et retrait d'une année. options : { monthly, monthlyEnd, withdrawal, withdrawalStart, withdrawalGrowth,
 * fromYear } :
 * - versements : 12 × `monthly` chaque année jusqu'à `monthlyEnd` inclus (vide : sans fin) ; négatif (`drain`) : un
 *   retrait chaque mois, comme dans les autres projections (lib/projection.js) ;
 * - retrait : `withdrawal` par an à partir de `withdrawalStart` (vide : l'année prochaine), qui augmente chaque année
 *   de `withdrawalGrowth` % (vide : WITHDRAWAL_GROWTH, 3 %).
 */
export function yearFlows(options, year) {
  const { monthly, monthlyEnd, withdrawal, withdrawalStart, withdrawalGrowth, fromYear } = options
  const flow = monthlyEnd == null || year <= monthlyEnd ? (Number(monthly) || 0) * 12 : 0
  const start = withdrawalStart ?? fromYear + 1
  const base = Math.max(0, Number(withdrawal) || 0)
  const growth = 1 + (withdrawalGrowth ?? WITHDRAWAL_GROWTH) / 100
  return { contribution: Math.max(0, flow), drain: Math.max(0, -flow), withdrawal: base > 0 && year >= start ? base * growth ** (year - start) : 0 }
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
const monthlyGrowth = (rate) => (1 + (Number(rate) || 0) / 100) ** (1 / 12)

/**
 * Patrimoine total année par année, d'aujourd'hui (`fromYear`) à la date de l'objectif (projectionSteps). Chaque mois,
 * dans cet ordre : le total grandit du rendement annuel moyen `rate` (en %, réparti sur douze mois ; 0 ou vide : sans
 * rendement), un douzième du retrait de l'année en sort (jamais plus que le total), puis le versement y entre
 * (yearFlows). Renvoie [{ year, total, contributions, withdrawals, interest, withdrawal }] : `contributions`, `withdrawals` et `interest`
 * cumulés depuis aujourd'hui (total = aujourd'hui + versements − retraits + intérêts), `withdrawal` : celui de l'année.
 */
export function projectTotals({ today, monthly = 0, monthlyEnd = null, rate = 0, indexation = 0, withdrawal = 0, withdrawalStart = null, withdrawalGrowth = null, fromYear, toYear, start = null, end = null }) {
  const options = { monthly, monthlyEnd, withdrawal, withdrawalStart, withdrawalGrowth, fromYear }
  const growth = monthlyGrowth(rate)
  const points = [{ year: fromYear, total: today, contributions: 0, withdrawals: 0, interest: 0, withdrawal: 0 }]
  let total = today
  let contributions = 0
  let withdrawals = 0
  const monthlyIndex = monthlyGrowth(indexation)
  let prices = 1
  for (const { year, months } of projectionSteps({ fromYear, toYear, start, end })) {
    let taken = 0
    for (const calendar of months) {
      const flows = yearFlows(options, calendar)
      total *= growth
      prices *= monthlyIndex
      const out = Math.min((flows.withdrawal + flows.drain * prices) / 12, Math.max(0, total))
      const paid = (flows.contribution / 12) * prices
      total = total - out + paid
      contributions += paid
      taken += out
    }
    withdrawals += taken
    points.push({ year, total, contributions, withdrawals, interest: total - today - contributions + withdrawals, withdrawal: taken })
  }
  return points
}

/**
 * Somme finale et montants visés à la date cible : le total d'aujourd'hui projeté jusqu'à `toYear` (versements
 * mensuels et rendement annuel moyen `rate`, comme buildPlan ; projectTotals), puis pour chaque catégorie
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
 * `toYear`. Pas de versements : le plan d'actions ne compte que le financier.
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

/**
 * Plan année par année, jusqu'à la date de l'objectif, calculé mois par mois (projectionSteps, comme projectTotals).
 * @param amounts  montants d'aujourd'hui par catégorie
 * @param target   pourcentages visés par catégorie (somme = 100)
 * @param monthly  versement mensuel (0 ou plus)
 * @param rate     rendement annuel moyen en % (réparti sur douze mois : chaque catégorie grandit d'autant)
 * @param indexation hausse annuelle du versement en %, mois après mois (0 : versement constant)
 * Autres options : `start` et `end` (projectionSteps) ; `monthlyEnd` (dernière année de versements), `withdrawal`,
 * `withdrawalStart`, `withdrawalGrowth` (yearFlows) : le retrait est pris dans chaque catégorie selon son poids, après
 * le rendement et avant le versement ; `withdrawn` de chaque année dans `steps`.
 * Renvoie { steps: [{ year, buys, sells, total, gap, withdrawn }], already, reachedYear, final } : achats (somme des
 * versements placés dans l'année) et ventes par catégorie, total après l'année, plus grand écart à la cible ; `already` :
 * cible atteinte dès aujourd'hui ; `reachedYear` : première année où elle l'est (à TOLERANCE près) grâce aux seuls
 * versements (l'année de départ si elle l'est déjà), sinon null ; `final` : montants à la date cible.
 */
export function buildPlan({ amounts, target, monthly, monthlyEnd = null, rate = 0, indexation = 0, withdrawal = 0, withdrawalStart = null, withdrawalGrowth = null, fromYear, toYear, start = null, end = null }) {
  const keys = [...new Set([...Object.keys(amounts), ...Object.keys(target)])]
  const current = Object.fromEntries(keys.map((key) => [key, amounts[key] ?? 0]))
  const already = maxGap(current, target, keys) <= TOLERANCE
  let reachedYear = already ? fromYear : null
  const options = { monthly, monthlyEnd, withdrawal, withdrawalStart, withdrawalGrowth, fromYear }
  const growth = monthlyGrowth(rate)
  const monthlyIndex = monthlyGrowth(indexation)
  let prices = 1
  const sum = () => keys.reduce((total, key) => total + current[key], 0)
  const wanted = (key, total) => ((target[key] ?? 0) / 100) * total
  const kept = (moves) => Object.fromEntries(Object.entries(moves).filter(([, amount]) => amount > 0.005))

  const years = projectionSteps({ fromYear, toYear, start, end })
  const steps = years.map(({ year, months }, index) => {
    const buys = {}
    const sells = {}
    let withdrawn = 0
    for (const calendar of months) {
      const flows = yearFlows(options, calendar)
      // Rendement du mois : chaque catégorie grandit d'autant (la répartition ne bouge pas)
      for (const key of keys) current[key] *= growth
      // Retrait du mois : pris dans chaque catégorie selon son poids (la répartition ne bouge pas)
      const before = sum()
      prices *= monthlyIndex
      const out = Math.min((flows.withdrawal + flows.drain * prices) / 12, Math.max(0, before))
      if (out > 0 && before > 0) for (const key of keys) current[key] -= (current[key] / before) * out
      withdrawn += out

      // 1. Versement du mois : d'abord ce qui manque, au prorata ; le reste selon la cible
      const paid = (flows.contribution / 12) * prices
      if (!(paid > 0)) continue
      const total = sum() + paid
      const missing = Object.fromEntries(keys.map((key) => [key, Math.max(0, wanted(key, total) - current[key])]))
      const need = Object.values(missing).reduce((all, v) => all + v, 0)
      const toMissing = Math.min(paid, need)
      for (const key of keys) {
        const amount = (need > 0 ? (missing[key] / need) * toMissing : 0) + wanted(key, paid - toMissing)
        buys[key] = (buys[key] ?? 0) + amount
        current[key] += amount
      }
    }

    // 2. Dernier mois : si les versements n'ont pas suffi, vendre ce qui dépasse et racheter ce qui manque
    const total = sum()
    if (index === years.length - 1 && maxGap(current, target, keys) > TOLERANCE) {
      for (const key of keys) {
        const diff = wanted(key, total) - current[key]
        if (diff > 0) buys[key] = (buys[key] ?? 0) + diff
        else sells[key] = -diff
        current[key] = wanted(key, total)
      }
    }

    const sold = kept(sells)
    const gap = maxGap(current, target, keys)
    if (reachedYear === null && !Object.keys(sold).length && gap <= TOLERANCE) reachedYear = year
    return { year, buys: kept(buys), sells: sold, total, gap, withdrawn }
  })
  return { steps, already, reachedYear, final: { ...current } }
}
