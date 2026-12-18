// Page « Portfolio Snapshot » : un instantané du patrimoine, calculé à partir de la table `portfolio`
// (positions actuelles) et, pour le point de départ des variations de l'année, du mois et depuis une date choisie, de la
// table `history` ;
// la variation sur 24 h part du total de portfolio gardé par le serveur la veille (`previous_day`).
// Fonctions pures : testables sans navigateur. Seules Asset et Assets Master Currency sont obligatoires ;
// les autres découpages (sous-type, instrument, enveloppe, courtier, zone) n'apparaissent que si la colonne existe.

import { findColumn, latestDate, requireColumns, rowsOf, splitBy, toLabel } from './aggregate.js'
import { amountTable, amountTotals } from './amounts.js'
import { assetParts } from './charts/assetDonut.js'
import { splitGoals } from './charts/flowTrend.js'
import { NOT_QUOTED } from './charts/volatility.js'
import { envelopeLabel } from './charts/envelopes.js'
import { capitalize, formatAmount, formatAmountChange, formatChange, percent } from './format.js'
import { t } from '../i18n/index.js'

/**
 * Détail de chaque part de l'anneau, pour son infobulle : { [nom de la part]: { groups } }.
 * groups : un par sous-type (`Sub Asset` ; un seul, sans titre, sans cette colonne), du plus gros au plus petit,
 * { label, amount, positions: [{ label, amount }] } ; position = instrument (et son enveloppe), lignes identiques
 * additionnées ; toutes, sans limite. Une position seule qui porte le nom de son sous-type n'est pas répétée. La part
 * « Autres » détaille les types qu'elle regroupe.
 * Montants de `rows` : bruts ou nets selon le bouton, comme l'anneau.
 */
function typeDetails(rows, columns, assetColumn, valueColumn, parts) {
  const sub = findColumn(columns, ['Sub Asset'])
  const instrument = findColumn(columns, ['Instrument'])
  const envelope = findColumn(columns, ['Envelope'])
  // type (minuscules) -> sous-type -> position -> montant
  const byType = new Map()
  for (const row of rows) {
    const amount = Number(row[valueColumn]) || 0
    if (!amount) continue
    const type = toLabel(row[assetColumn]).toLowerCase()
    const group = sub ? toLabel(row[sub], t('data.unknown')) : ''
    const name = instrument ? toLabel(row[instrument], t('data.unknown')) : group || t('data.unknown')
    const place = envelope ? toLabel(row[envelope], '') : ''
    const label = place ? `${name} (${envelopeLabel(place)})` : name
    const groups = byType.get(type) ?? new Map()
    const positions = groups.get(group) ?? new Map()
    positions.set(label, (positions.get(label) ?? 0) + amount)
    groups.set(group, positions)
    byType.set(type, groups)
  }
  const sorted = (map) => [...map].sort((a, b) => b[1] - a[1])
  const typeGroups = (type) =>
    [...(byType.get(type) ?? new Map())].map(([label, positions]) => {
      const list = sorted(positions).map(([name, amount]) => ({ label: name, amount }))
      const amount = list.reduce((sum, position) => sum + position.amount, 0)
      const alone = list.length === 1 && list[0].label.toLowerCase() === label.toLowerCase()
      return { label, amount, positions: alone ? [] : list }
    })
  const known = new Set(parts.map((part) => part.name.toLowerCase()))
  const details = {}
  for (const part of parts) {
    let groups
    if (known.has(part.name.toLowerCase()) && byType.has(part.name.toLowerCase())) {
      groups = typeGroups(part.name.toLowerCase())
    } else {
      // « Autres » : un groupe par type regroupé, avec ses positions
      groups = [...byType.keys()]
        .filter((type) => !known.has(type))
        .map((type) => {
          const positions = typeGroups(type).flatMap((group) => (group.positions.length ? group.positions : [{ label: group.label, amount: group.amount }]))
          return { label: capitalize(type), amount: positions.reduce((sum, p) => sum + p.amount, 0), positions }
        })
    }
    groups.sort((a, b) => b.amount - a.amount)
    if (groups.length) details[part.name] = { groups }
  }
  return details
}

/** Variation signée en % : formatChange de format.js (une décimale, deux sous 1 %, vrai signe moins). */
export const signedPercent2 = formatChange

/** Totaux de `history` par date de relevé (objectifs écartés), avant la date des positions ; null si inutilisable. */
function recordTotals(history, asOfIso) {
  try {
    const cols = requireColumns(history, { date: ['Date'], value: ['Assets Master Currency'] })
    const labels = [findColumn(history.columns, ['Asset']), findColumn(history.columns, ['Instrument'])].filter(Boolean)
    const { totals } = splitGoals(rowsOf(history), cols.date, cols.value, labels)
    const dates = [...totals.keys()].filter((iso) => iso < asOfIso).sort()
    return dates.length ? { totals, dates } : null
  } catch {
    return null // pas d'historique exploitable : les variations restent « – », la page s'affiche quand même
  }
}

/** Variation depuis un relevé : { fraction, amount (écart dans la devise d'affichage), since } ; null si base ≤ 0. */
function changeSince(base, since, currentTotal) {
  if (!(base > 0)) return null
  return { fraction: (currentTotal - base) / base, amount: currentTotal - base, since }
}

/** Écart d'une variation dans la devise d'affichage, signé : formatAmountChange de format.js (masqué par Privacy). */
export const signedAmount = formatAmountChange

/**
 * Variation du patrimoine depuis le début de l'année et du mois.
 * Point d'arrivée : le patrimoine d'aujourd'hui (`currentTotal`, table `portfolio`) à la date des positions `asOfIso`.
 * Point de départ, d'après `history` (total des actifs par date) : le dernier relevé avant le 1er du mois / de l'année
 * de la date des positions, sinon le premier relevé de la période (avant la date des positions). Les objectifs (lignes
 * sans Asset ni Instrument) ne sont pas des relevés : ils sont écartés, comme sur le graphique de tendance de Flow.
 * La variation inclut les versements et retraits : ce n'est pas un rendement de placement.
 * Renvoie { year, month } ; chaque valeur est { fraction, amount, since } ou null si on ne peut pas la calculer.
 */
export function periodChanges(history, asOfIso, currentTotal) {
  const none = { year: null, month: null }
  if (!asOfIso || !Number.isFinite(currentTotal)) return none
  const records = recordTotals(history, asOfIso)
  if (!records) return none
  const { totals, dates } = records
  const change = (periodStart) => {
    const before = dates.filter((iso) => iso < periodStart)
    const reference = before.length ? before[before.length - 1] : dates.find((iso) => iso >= periodStart)
    return reference ? changeSince(totals.get(reference), reference, currentTotal) : null
  }
  return { year: change(`${asOfIso.slice(0, 4)}-01-01`), month: change(`${asOfIso.slice(0, 7)}-01`) }
}

/**
 * Variation depuis une date choisie (`sinceIso`, AAAA-MM-JJ) : départ au dernier relevé de `history` de ce jour-là ou
 * d'avant, sinon au premier relevé d'après (toujours avant la date des positions). Même calcul que l'année et le mois.
 * Renvoie { fraction, amount, since } ; null sans date, avec une date pas antérieure aux positions, ou sans relevé.
 */
export function customChange(history, asOfIso, currentTotal, sinceIso) {
  if (!sinceIso || !asOfIso || sinceIso >= asOfIso || !Number.isFinite(currentTotal)) return null
  const records = recordTotals(history, asOfIso)
  if (!records) return null
  const { totals, dates } = records
  const before = dates.filter((iso) => iso <= sinceIso)
  const reference = before.length ? before[before.length - 1] : dates.find((iso) => iso > sinceIso)
  return reference ? changeSince(totals.get(reference), reference, currentTotal) : null
}

/**
 * Variation sur 24 h : le patrimoine d'aujourd'hui (`currentTotal`) comparé au total de portfolio gardé par le serveur
 * le jour précédent (`previous` = champ `previous_day` de la table portfolio : { date, assets, liabilities }, déjà
 * dans la devise d'affichage). Renvoie { fraction, amount, since } ou null (premier jour, taux manquant…).
 */
export function dayChange(previous, mode, currentTotal) {
  if (!previous || !Number.isFinite(currentTotal)) return null
  const base = mode === 'net' ? previous.assets + previous.liabilities : previous.assets
  return changeSince(base, previous.date, currentTotal)
}

/**
 * Détail de la variation sur 24 h (`day` : { amount }) : part due aux prix des placements cotés, et le reste.
 * Prix d'une ligne la veille : `previous.prices` (prix gardés par le serveur à la synchronisation, déjà dans la devise
 * d'affichage, change compris) ; ligne = « instrument|enveloppe|courtier » en minuscules, comme côté serveur. Part des
 * prix = somme, sur les lignes cotées (hors liquidités, immobilier, biens qui se déprécient, objets : NOT_QUOTED) qui
 * avaient un prix la veille, de quantité d'aujourd'hui × (prix d'aujourd'hui − prix de la veille) : la même mesure que
 * « Variation par sous-type », à quantités constantes. Le reste : liquidités, immobilier, dettes, achats et ventes,
 * placements nouveaux. Renvoie { prices, rest, lines } ou null (pas de 24 h, ou relevé de la veille sans prix).
 */
export function dayBreakdown(portfolio, previous, day) {
  const prices = previous?.prices
  if (!day || !prices || !Object.keys(prices).length) return null
  const instrument = findColumn(portfolio.columns, ['Instrument'])
  const quantity = findColumn(portfolio.columns, ['Quantity'])
  const value = findColumn(portfolio.columns, ['Assets Master Currency'])
  if (!instrument || !quantity || !value) return null
  const asset = findColumn(portfolio.columns, ['Asset'])
  const envelope = findColumn(portfolio.columns, ['Envelope'])
  const broker = findColumn(portfolio.columns, ['Broker'])
  const lower = (text) => String(text ?? '').trim().toLowerCase()
  // Lignes identiques (achats successifs) additionnées, comme line_prices côté serveur
  const lines = new Map()
  for (const row of rowsOf(portfolio)) {
    const amount = Number(row[value])
    const units = Number(row[quantity])
    if (!lower(row[instrument]) || !(amount > 0) || !(units > 0)) continue
    if (asset && NOT_QUOTED.has(lower(row[asset]))) continue
    const key = [row[instrument], envelope ? row[envelope] : '', broker ? row[broker] : ''].map(lower).join('|')
    const line = lines.get(key) ?? { amount: 0, units: 0 }
    line.amount += amount
    line.units += units
    lines.set(key, line)
  }
  let effect = 0
  let count = 0
  for (const [key, line] of lines) {
    if (!(prices[key] > 0)) continue // placement nouveau : dans le reste
    effect += line.amount - line.units * prices[key]
    count += 1
  }
  if (!count) return null
  return { prices: effect, rest: day.amount - effect, lines: count }
}

/**
 * Vrai si la variation d'un jour (`day` : { since }) part bien de la veille de la date des positions `asOfIso` ;
 * faux après une synchronisation sautée (le total gardé le plus récent est plus ancien).
 */
export function sinceYesterday(day, asOfIso) {
  if (!day?.since || !asOfIso) return false
  const before = new Date(Date.parse(`${asOfIso}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  return day.since === before
}

const MAX_ITEMS = 6 // au-delà, le reste est regroupé en « Autres »

/** Montants d'un découpage (Tes dettes, par instrument) : les 6 plus gros, le reste en « Autres », avec la part de chacun dans `total`. */
function topItems(rows, column, valueColumn, total) {
  const { entries } = splitBy(rows, column, valueColumn)
  const shown = entries.slice(0, MAX_ITEMS)
  const rest = entries.slice(MAX_ITEMS)
  const items = shown.map((entry) => ({ name: entry.name, value: entry.value, share: entry.value / total }))
  if (rest.length) {
    const value = rest.reduce((sum, entry) => sum + entry.value, 0)
    items.push({ name: t('data.othersCount', { count: rest.length }), value, share: value / total })
  }
  return items
}

/**
 * Vue Tableau de « Ton patrimoine » : type par type (du plus gros au plus petit, comme la liste à côté de l'anneau),
 * une ligne « Total du type » (son montant et sa part, ceux de la liste), puis chaque position par sous-type, avec son
 * montant et sa part du total. En net, un prêt est une position négative de son type : le total du type est net, une
 * position d'actif peut donc dépasser 100 %. Les mêmes chiffres que l'infobulle de l'anneau (`details`).
 * Renvoie { columns, rows, numeric } pour DataTableView.
 */
export function detailTable(model) {
  const rows = []
  for (const part of [...model.parts].sort((a, b) => b.value - a.value)) {
    const groups = model.details[part.name]?.groups ?? []
    rows.push([part.name, '', t('snapshotPage.table.typeTotal'), formatAmount(part.value), percent(part.share)])
    for (const group of groups) {
      const positions = group.positions.length ? group.positions : [{ label: group.label, amount: group.amount }]
      for (const position of positions) {
        rows.push([part.name, group.label, position.label, formatAmount(position.amount), percent(position.amount / model.total)])
      }
    }
  }
  return {
    columns: [t('snapshotPage.table.type'), t('snapshotPage.table.sub'), t('snapshotPage.table.position'), t('chart.amount'), t('snapshotPage.table.share')],
    rows,
    numeric: [false, false, false, true, true],
  }
}

/**
 * Construit tout ce qu'affiche la page.
 * @param portfolio table `portfolio` de l'API
 * @param history   table `history` (ou null) : sert seulement aux variations de l'année et du mois
 * @param today     "AAAA-MM-JJ" : date de référence si la table n'a pas de colonne Date
 * @param mode      'gross' ou 'net' (bouton Brut / Net de Charts, lib/amounts.js) : montants de l'anneau, de son
 *                  tableau et des variations (année, mois, 24 h).
 */
/**
 * Instantané de la page Snapshot. `since` : date choisie pour la quatrième variation (AAAA-MM-JJ, '' = aucune).
 */
export function buildSnapshot(portfolio, history = null, today = new Date().toISOString().slice(0, 10), mode = 'gross', since = '') {
  const cols = requireColumns(portfolio, { asset: ['Asset'], value: ['Assets Master Currency'] })
  const rows = rowsOf(amountTable(portfolio, mode))

  // `total` : somme des types affichés (brut, ou net sans les types négatifs) ; base des parts
  const { entries, total } = splitBy(rows, cols.asset, cols.value)
  if (!entries.length) return { empty: t('errors.noPositive', { table: 'portfolio' }) }

  // Brut et net d'aujourd'hui (dettes = montants négatifs ; net = actifs + dettes) : point d'arrivée des variations
  const { assets: gross, debts: liabilities } = amountTotals(portfolio)
  const net = gross + liabilities

  // Tes dettes (mode Brut) : par instrument, en positif, avec leur part du total des dettes
  const debtColumn = findColumn(portfolio.columns, ['Instrument']) ?? cols.asset
  const debts = mode === 'gross' && liabilities < 0 ? topItems(rowsOf(amountTable(portfolio, 'debt')), debtColumn, cols.value, -liabilities) : []

  const dateColumn = findColumn(portfolio.columns, ['Date'])
  const asOf = (dateColumn && latestDate(rows, dateColumn)) || today

  const current = mode === 'net' ? net : gross // point d'arrivée des variations
  const day = dayChange(portfolio.previous_day, mode, current)

  // Anneau des types d'actifs (mêmes couleurs que partout sur le site)
  const parts = assetParts(entries, total)
  const details = typeDetails(rows, portfolio.columns, cols.asset, cols.value, parts) // infobulle de l'anneau
  const byValue = [...parts].sort((a, b) => b.value - a.value)

  return {
    asOf,
    mode,
    total,
    gross,
    net,
    liabilities,
    debts,
    parts,
    details,
    legend: byValue.map((part) => ({
      name: part.name,
      color: part.color,
      amount: formatAmount(part.value),
      share: percent(part.share),
    })),
    changes: {
      ...(history ? periodChanges(amountTable(history, mode), asOf, current) : { year: null, month: null }),
      day,
      dayDetail: dayBreakdown(portfolio, portfolio.previous_day, day), // détail du 24 h : prix des placements cotés et le reste
      custom: history ? customChange(amountTable(history, mode), asOf, current, since) : null,
    },
  }
}
