// Page « Performance » (/charts/performance) : ce que ton patrimoine a vraiment rapporté, versements mis à part.
// Fonctions pures, testables sans navigateur (tests/returns.test.js).
//
// Données :
// - patrimoine : table `history`, toujours en **net** (actifs moins dettes) quel que soit le bouton Brut / Net : un
//   remboursement de prêt fait baisser la dette autant que le compte, ce n'est ni un gain ni une perte. Le relevé
//   qui clôt chaque mois (daté du 1er au 15 : le mois d'avant) ; les objectifs (lignes sans Asset ni Instrument) ne sont pas des relevés. Avec le mois
//   prochain du serveur (positions actuelles de portfolio), le dernier point est le patrimoine d'aujourd'hui, à la date
//   des positions ;
// - versements : table `inout`, une ligne = in - out - tax (sorties et impôts saisis en négatif comptés en valeur
//   absolue), à sa date. Un versement positif fait monter le patrimoine sans être un gain ;
// - patrimoine financier ou d'usage seul (réglage de la page) : si inout a une colonne Wealth (« Patrimoine »), les
//   lignes de ce patrimoine (scopeFlows, lib/flowWealth.js) ;
// - sans cette colonne, patrimoine financier seul : tes versements ne disent pas ce qui va au financier (prêt de la
//   maison, bitcoin, livrets…). Les achats et les ventes se lisent alors dans history, ligne par ligne (positionFlows) :
//   d'un relevé au suivant, la variation de quantité d'une ligne, au cours du relevé d'arrivée, est de l'argent mis ou
//   retiré, pas un gain. Seul le cours des lignes avec une quantité fait la performance.
//
// Entre deux relevés (une « sous-période ») :
//   gain = patrimoine d'arrivée - patrimoine de départ - versements de la sous-période
//   rendement = gain / (patrimoine de départ + versements pondérés par le temps passé placés) (méthode de Dietz modifiée)
// Sur la période choisie :
// - Investi = patrimoine de départ + versements nets ; Gain = patrimoine d'arrivée - Investi ;
// - Performance (TWR, rendement pondéré par le temps) : produit des (1 + rendement) des sous-périodes, moins 1. Elle ne
//   dépend pas du moment ni du montant de tes versements : c'est la performance de tes placements ;
// - Rendement annuel (IRR / XIRR, pondéré par les montants) : le taux annuel qui, appliqué à ton patrimoine de départ et
//   à chacun de tes versements, donne ton patrimoine d'arrivée. Il tient compte du moment de tes versements ;
// - perte maximale (drawdown) : la plus forte baisse de la performance cumulée depuis un sommet ;
// - volatilité : écart-type des rendements des sous-périodes, ramené à un an ; ratio de Sharpe : (performance annuelle
//   - taux sans risque) / volatilité. Taux annuels (IRR, Sharpe, performance annuelle) seulement sur un an ou plus ;
// - meilleur et pire mois, part des mois en hausse, performance de chaque année civile et de chaque mois.

import { findColumn, requireColumns, rowsOf, toNumber } from './aggregate.js'
import { amountTable } from './amounts.js'
import { recordRows } from './charts/flowData.js'
import { splitGoals } from './charts/flowTrend.js'
import { isoToTimestamp, monthClosings } from './dates.js'
import { usageFlowTest } from './flowWealth.js'
import { splitRatio } from './splits.js'
import { usageTest } from './usageWealth.js'

const DAY = 86_400_000
const YEAR_DAYS = 365.25
/** En dessous de ce nombre de sous-périodes, volatilité et ratio de Sharpe ne disent rien : ils ne sont pas calculés. */
export const MIN_RETURNS = 6
/**
 * Un taux annuel (performance annuelle, IRR, ratio de Sharpe) seulement sur un an, à deux semaines près (les relevés ne
 * tombent pas toujours le même jour) : sur quelques mois, il exagère.
 */
export const MIN_YEAR_DAYS = 350
/** Un relevé manquant : une sous-période de plus d'une fois et demie la durée habituelle ne compte pas comme « un mois ». */
const LONG_STEP = 1.5

const daysBetween = (a, b) => (isoToTimestamp(b) - isoToTimestamp(a)) / DAY

/**
 * Patrimoine net de `history` au relevé qui clôt chaque mois (monthClosings de dates.js ; `key` : ce mois) : { points: [{ iso, key, value }], current, positionsDate,
 * positionFlows }.
 * `scope` : 'all' (tout le patrimoine), 'financial' ou 'usage' : seulement les lignes de ce patrimoine (usageTest de
 * lib/usageWealth.js, avec les sous-types d'usage `usageNames` du profil ; les biens se reconnaissent d'après tout
 * history : un ancien relevé sans Sub Asset suit les relevés suivants). Les objectifs restent à part.
 * Les lignes du mois prochain (positions actuelles, `projection` du serveur) comptent à la date des positions ;
 * les relevés datés de ce jour-là ou après sont alors écartés (comme sur Snapshot). Un relevé étalé sur plusieurs jours
 * compte en entier, à sa dernière date (recordRows de charts/flowData.js).
 * `positionFlows` (périmètre autre que 'all', avec une colonne Quantity ; sinon null) : l'argent mis ou retiré entre
 * deux points, lu dans les lignes (voir positionFlows), un versement par point à sa date.
 */
export function readWealth(history, { scope = 'all', usageNames = [] } = {}) {
  const cols = requireColumns(history, { date: ['Date'], value: ['Assets Master Currency'] })
  const net = amountTable(history, 'net')
  const labels = [findColumn(net.columns, ['Asset']), findColumn(net.columns, ['Instrument'])].filter(Boolean)
  const projection = history?.projection?.rows && history.projection.source_date ? history.projection : null
  const current = Boolean(projection) && rowsOf(net).some((row) => row[cols.date] === projection.date)

  // Relevés de la feuille, chacun entier à sa date (recordRows), puis les positions actuelles à la leur
  const dated = rowsOf(net).filter((row) => row[cols.date])
  const isCurrent = (row) => current && row[cols.date] === projection.date
  const records = recordRows(dated.filter((row) => !isCurrent(row)), cols.date)
  const rows = !current
    ? records
    : [
        ...records.filter((row) => row[cols.date] < projection.source_date),
        ...dated.filter(isCurrent).map((row) => ({ ...row, [cols.date]: projection.source_date })),
      ]
  const isUsage = scope === 'all' ? null : usageTest(net, usageNames, net)
  const kept = isUsage ? rows.filter((row) => !isPosition(row, labels) || isUsage(row) === (scope === 'usage')) : rows
  const { totals } = splitGoals(kept, cols.date, cols.value, labels)

  // Relevé qui clôt chaque mois : celui du 5 janvier ferme décembre (monthClosings)
  const points = monthClosings([...totals.keys()]).map(({ key, iso }) => ({ iso, key, value: totals.get(iso) }))
  const quantity = findColumn(net.columns, ['Quantity'])
  const flows = scope !== 'all' && quantity ? positionFlows(kept, points, { ...cols, quantity, labels, columns: net.columns }) : null
  return { points, current, positionsDate: current ? projection.source_date : '', positionFlows: flows }
}

/* ---------- Achats et ventes lus dans les lignes (patrimoine financier seul) ---------- */

// Une ligne d'un relevé à l'autre : même type, sous-type, enveloppe, courtier, instrument et ticker
const LINE_COLUMNS = [['Asset'], ['Sub Asset'], ['Envelope'], ['Broker'], ['Instrument'], ['Ticker']]

/**
 * Argent mis ou retiré entre deux points consécutifs de `points`, lu dans les lignes `rows` : [{ iso, amount }], un par
 * point à partir du deuxième, à la date du point d'arrivée. Pour chaque ligne :
 * - avec une quantité aux deux relevés et un montant à l'arrivée : (quantité d'arrivée - quantité de départ) × cours
 *   d'arrivée (montant / quantité). Ce que valaient les parts déjà là est un gain ou une perte ; les parts achetées ou
 *   vendues sont un versement ou un retrait ; une division de titres (10 parts deviennent 100) n'est ni l'un ni l'autre ;
 * - sinon (ligne nouvelle ou disparue, sans quantité : liquidités, livrets…) : toute la variation de son montant. Un
 *   achat apparaît à son montant, une vente à son dernier montant connu, un livret ne rapporte rien.
 * Le versement est daté de l'arrivée : il ne pèse pas dans le rendement de la sous-période (Dietz).
 */
export function positionFlows(rows, points, cols) {
  const columns = LINE_COLUMNS.map((names) => findColumn(cols.columns, names)).filter(Boolean)
  const wanted = new Set(points.map((point) => point.iso))
  const lines = new Map() // iso -> clé de ligne -> { quantity, value }
  for (const row of rows) {
    const iso = row[cols.date]
    if (!wanted.has(iso) || !isPosition(row, cols.labels)) continue
    const key = columns.map((column) => text(row[column]).toLowerCase()).join('|')
    const byLine = lines.get(iso) ?? new Map()
    lines.set(iso, byLine)
    const line = byLine.get(key) ?? { quantity: 0, value: 0 }
    line.quantity += toNumber(row[cols.quantity])
    line.value += toNumber(row[cols.value])
    byLine.set(key, line)
  }
  const flows = []
  for (let index = 1; index < points.length; index++) {
    const before = lines.get(points[index - 1].iso) ?? new Map()
    const after = lines.get(points[index].iso) ?? new Map()
    let amount = 0
    for (const key of new Set([...before.keys(), ...after.keys()])) {
      const a = before.get(key) ?? { quantity: 0, value: 0 }
      const b = after.get(key) ?? { quantity: 0, value: 0 }
      // Division de titres : les parts d'avant comptent en parts d'après, ce n'est pas un achat (lib/splits.js)
      const held = a.quantity * splitRatio({ quantity: a.quantity, amount: a.value }, { quantity: b.quantity, amount: b.value })
      amount += a.quantity && b.quantity && b.value ? ((b.quantity - held) * b.value) / b.quantity : b.value - a.value
    }
    flows.push({ iso: points[index].iso, amount })
  }
  return flows
}

/* ---------- Patrimoine financier et patrimoine d'usage (réglage de la page) ---------- */

const text = (value) => String(value ?? '').trim()
const isPosition = (row, labels) => labels.some((column) => text(row[column]))

/** Périmètres proposés : tout le patrimoine, le financier seul, l'usage seul. */
export const SCOPES = ['all', 'financial', 'usage']

/**
 * Vrai si les relevés de `history` ont à la fois du patrimoine financier et du patrimoine d'usage (usageTest, sous-types
 * `usageNames`) : sinon, le choix n'a pas de sens et la page ne le propose pas.
 */
export function hasUsageSplit(history, usageNames = []) {
  const net = amountTable(history, 'net')
  const labels = [findColumn(net.columns, ['Asset']), findColumn(net.columns, ['Instrument'])].filter(Boolean)
  const value = findColumn(net.columns, ['Assets Master Currency'])
  const isUsage = usageTest(net, usageNames, net)
  let financial = false
  let usage = false
  for (const row of rowsOf(net)) {
    if (!isPosition(row, labels) || !toNumber(row[value])) continue
    if (isUsage(row)) usage = true
    else financial = true
    if (financial && usage) return true
  }
  return false
}

/** Versements nets de `inout`, un par ligne datée et non nulle : [{ iso, amount }] du plus ancien au plus récent. */
export function readFlows(inout) {
  if (!inout) return []
  const cols = requireColumns(inout, { date: ['Date'], inflow: ['In'], outflow: ['Out'] })
  const tax = findColumn(inout.columns, ['Tax'])
  return rowsOf(inout)
    .map((row) => ({
      iso: row[cols.date],
      amount: toNumber(row[cols.inflow]) - Math.abs(toNumber(row[cols.outflow])) - (tax ? Math.abs(toNumber(row[tax])) : 0),
    }))
    .filter((flow) => flow.iso && flow.amount !== 0)
    .sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0))
}

/**
 * Argent mis ou retiré du patrimoine `scope` ('financial' ou 'usage') : { flows, source }, d'après `wealth` (readWealth de
 * ce patrimoine) et `inout`. `source` :
 * - 'inout' : inout dit à quel patrimoine va chaque ligne (usageFlowTest) ; ses lignes, à leur date. Avant sa première
 *   ligne, rien n'est noté : pour le financier, les achats et les ventes lus dans history (positionFlows) en tiennent lieu ;
 * - 'positions' : financier, lu dans history ;
 * - 'all' : financier, sans colonne Quantity dans history : tous les versements ;
 * - 'none' : usage, versements inconnus.
 * Lève une DataError si inout doit être lue et n'a pas ses colonnes.
 */
export function scopeFlows(scope, wealth, inout) {
  const positions = scope === 'financial' ? wealth.positionFlows : null
  const isUsage = usageFlowTest(inout)
  if (isUsage) {
    const all = readFlows(inout)
    const own = readFlows({ ...inout, rows: rowsOf(inout).filter((row) => isUsage(row) === (scope === 'usage')) })
    const before = all.length ? (positions ?? []).filter((flow) => flow.iso < all[0].iso) : []
    return { flows: [...before, ...own], source: 'inout' }
  }
  if (positions) return { flows: positions, source: 'positions' }
  return scope === 'usage' ? { flows: [], source: 'none' } : { flows: readFlows(inout), source: 'all' }
}

/**
 * Points de la période des mois `from` à `to` ("2026-03", vides : sans limite) : le point de départ est le relevé qui clôt
 * le mois d'avant `from` (la période commence là où il s'arrête), sinon le premier relevé de la période.
 */
export function periodPoints(points, from = '', to = '') {
  const inside = points.filter((point) => (!from || point.key >= from) && (!to || point.key <= to))
  if (!inside.length) return []
  const before = from ? points.filter((point) => point.key < from) : []
  return before.length ? [before[before.length - 1], ...inside] : inside
}

/**
 * Taux annuel r tel que la somme des flux actualisés soit nulle : sum(amount * (1 + r)^(-années depuis le premier flux)).
 * Flux vus de ta poche : ce que tu places est négatif, ce que tu récupères (le patrimoine d'arrivée) positif.
 * Newton, puis dichotomie si Newton ne converge pas. null s'il n'y a pas de solution (tous les flux du même signe).
 */
export function xirr(cashflows) {
  if (cashflows.length < 2) return null
  const t0 = isoToTimestamp(cashflows[0].iso)
  const flows = cashflows.map((flow) => ({ years: (isoToTimestamp(flow.iso) - t0) / DAY / YEAR_DAYS, amount: flow.amount }))
  if (!flows.some((flow) => flow.amount > 0) || !flows.some((flow) => flow.amount < 0)) return null
  if (!(flows[flows.length - 1].years > 0)) return null
  const npv = (rate) => flows.reduce((sum, flow) => sum + flow.amount * (1 + rate) ** -flow.years, 0)
  const slope = (rate) => flows.reduce((sum, flow) => sum - flow.years * flow.amount * (1 + rate) ** (-flow.years - 1), 0)

  let rate = 0.05
  for (let i = 0; i < 50; i++) {
    const value = npv(rate)
    const derivative = slope(rate)
    if (!Number.isFinite(value) || !Number.isFinite(derivative) || derivative === 0) break
    const next = rate - value / derivative
    if (!(next > -1) || !Number.isFinite(next)) break
    if (Math.abs(next - rate) < 1e-10) return next
    rate = next
  }

  // Dichotomie entre -99,99 % et +10 000 % par an
  let low = -0.9999
  let high = 100
  let fLow = npv(low)
  if (!Number.isFinite(fLow) || Math.sign(fLow) === Math.sign(npv(high))) return null
  for (let i = 0; i < 200; i++) {
    const mid = (low + high) / 2
    const fMid = npv(mid)
    if (Math.abs(fMid) < 1e-7 || high - low < 1e-12) return mid
    if (Math.sign(fMid) === Math.sign(fLow)) {
      low = mid
      fLow = fMid
    } else high = mid
  }
  return (low + high) / 2
}

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length
function stdev(values) {
  const m = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1))
}

/** Taux annuel équivalent d'une performance `total` obtenue en `days` jours (null sur moins d'un jour). */
export const annualize = (total, days) => (days >= 1 && total > -1 ? (1 + total) ** (YEAR_DAYS / days) - 1 : null)

/**
 * Tous les chiffres de la page pour des points de patrimoine (déjà réduits à la période) et des versements.
 * `riskFree` : taux sans risque annuel (0.02 = 2 %), pour le ratio de Sharpe.
 * Taux annuels (`twrAnnual`, `irr`, `sharpe`) null sur moins d'un an (MIN_YEAR_DAYS, `fullYear`).
 * Retourne null s'il y a moins de deux relevés.
 */
export function computeReturns(points, flows, { riskFree = 0 } = {}) {
  if (points.length < 2) return null
  const start = points[0]
  const end = points[points.length - 1]
  const days = daysBetween(start.iso, end.iso)
  const inPeriod = flows.filter((flow) => flow.iso > start.iso && flow.iso <= end.iso)

  // Sous-périodes : versements, gain et rendement entre deux relevés
  const steps = []
  let index = 1
  let invested = start.value
  const series = [{ iso: start.iso, key: start.key, value: start.value, invested, growth: 0, drawdown: 0 }]
  let growth = 1 // performance cumulée (1 = départ)
  let peak = { growth: 1, iso: start.iso }
  let maxDrawdown = { depth: 0, peakIso: start.iso, troughIso: start.iso, recoveredIso: null, peakGrowth: 1 }
  let skipped = 0

  for (; index < points.length; index++) {
    const a = points[index - 1]
    const b = points[index]
    const length = daysBetween(a.iso, b.iso)
    const inside = inPeriod.filter((flow) => flow.iso > a.iso && flow.iso <= b.iso)
    const net = inside.reduce((sum, flow) => sum + flow.amount, 0)
    const weighted = inside.reduce((sum, flow) => sum + (flow.amount * daysBetween(flow.iso, b.iso)) / length, 0)
    const gain = b.value - a.value - net
    const base = a.value + weighted
    // Patrimoine de départ nul ou négatif : pas de rendement mesurable sur cette sous-période (elle est sautée)
    const rate = base > 0 ? gain / base : null
    if (rate === null) skipped += 1
    else growth *= 1 + rate
    invested += net
    steps.push({ from: a.iso, to: b.iso, fromKey: a.key, key: b.key, flows: net, gain, rate })

    if (growth > peak.growth) peak = { growth, iso: b.iso }
    const drawdown = growth / peak.growth - 1
    if (drawdown < maxDrawdown.depth) {
      maxDrawdown = { depth: drawdown, peakIso: peak.iso, troughIso: b.iso, recoveredIso: null, peakGrowth: peak.growth }
    }
    series.push({ iso: b.iso, key: b.key, value: b.value, invested, growth: growth - 1, drawdown })
  }

  // Perte maximale effacée : premier relevé après le creux où la performance retrouve son sommet d'avant
  const { peakGrowth, ...drawdownInfo } = maxDrawdown
  drawdownInfo.recoveredIso =
    series.find((point) => point.iso > maxDrawdown.troughIso && point.growth + 1 >= peakGrowth - 1e-12)?.iso ?? null

  const netFlows = inPeriod.reduce((sum, flow) => sum + flow.amount, 0)
  const inflows = inPeriod.filter((flow) => flow.amount > 0).reduce((sum, flow) => sum + flow.amount, 0)
  const outflows = inPeriod.filter((flow) => flow.amount < 0).reduce((sum, flow) => sum - flow.amount, 0)
  const totalInvested = start.value + netFlows
  const gain = end.value - totalInvested
  const twr = growth - 1
  const twrAnnual = annualize(twr, days)

  // IRR : tu places le patrimoine de départ et chaque versement, tu récupères le patrimoine d'arrivée
  const irr = xirr([
    { iso: start.iso, amount: -start.value },
    ...inPeriod.map((flow) => ({ iso: flow.iso, amount: -flow.amount })),
    { iso: end.iso, amount: end.value },
  ])

  // Relevé manquant : sa sous-période reste dans la performance, mais n'est pas un mois (volatilité, meilleur et pire
  // mois, mois en hausse)
  const lengths = new Map(steps.map((step) => [step, daysBetween(step.from, step.to)]))
  const usual = [...lengths.values()].sort((x, y) => x - y)[Math.floor(steps.length / 2)]
  const rates = steps.filter((step) => step.rate !== null && lengths.get(step) <= usual * LONG_STEP)
  const meanDays = mean(rates.length ? rates.map((step) => lengths.get(step)) : [days])
  const volatility = rates.length >= MIN_RETURNS ? stdev(rates.map((step) => step.rate)) * Math.sqrt(YEAR_DAYS / meanDays) : null
  const fullYear = days >= MIN_YEAR_DAYS
  const sharpe = volatility && twrAnnual !== null && fullYear ? (twrAnnual - riskFree) / volatility : null
  const ranked = [...rates].sort((x, y) => x.rate - y.rate)

  return {
    start,
    end,
    days,
    flowsCount: inPeriod.length,
    netFlows,
    inflows,
    outflows,
    invested: totalInvested,
    gain,
    gainPct: totalInvested > 0 ? gain / totalInvested : null,
    twr,
    twrAnnual: fullYear ? twrAnnual : null, // sur moins d'un an, un taux annuel exagère : non affiché
    irr: fullYear ? irr : null,
    fullYear,
    maxDrawdown: drawdownInfo,
    volatility,
    sharpe,
    riskFree,
    best: ranked.length ? ranked[ranked.length - 1] : null,
    worst: ranked.length ? ranked[0] : null,
    positiveShare: rates.length ? rates.filter((step) => step.rate > 0).length / rates.length : null,
    returnsCount: rates.length,
    skipped,
    steps,
    series,
    years: yearlyReturns(steps),
  }
}

/**
 * Performance de chaque année civile : produit des rendements des sous-périodes qui closent un mois de l'année, gain et
 * versements de l'année. `partial` : l'année n'est pas couverte en entier (première ou dernière année de la période).
 */
export function yearlyReturns(steps) {
  const years = new Map()
  for (const step of steps) {
    const year = step.key.slice(0, 4)
    const entry = years.get(year) ?? { year, growth: 1, gain: 0, flows: 0, measured: 0, from: step.from, to: step.to, fromKey: step.fromKey, key: step.key }
    if (step.rate !== null) {
      entry.growth *= 1 + step.rate
      entry.measured += 1
    }
    entry.gain += step.gain
    entry.flows += step.flows
    entry.to = step.to
    entry.key = step.key
    years.set(year, entry)
  }
  return [...years.values()].map(({ growth, measured, fromKey, key, ...entry }) => ({
    ...entry,
    rate: measured ? growth - 1 : null,
    partial: fromKey.slice(0, 4) === entry.year || key.slice(5, 7) !== '12',
  }))
}

/** Mois ("2026-03") du premier au dernier point, sans trou : les crans du curseur de la période. */
export function monthKeys(points) {
  if (!points.length) return []
  const index = (key) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1
  const keys = []
  for (let i = index(points[0].key); i <= index(points[points.length - 1].key); i++) {
    keys.push(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`)
  }
  return keys
}
