// Page « Portfolio Snapshot » : un instantané du patrimoine, calculé à partir de la table `portfolio`
// (positions actuelles) et, pour le point de départ des variations de l'année, du mois et depuis une date choisie, de la
// table `history` ;
// la variation sur 24 h part du total de portfolio gardé par le serveur la veille (`previous_day`).
// Fonctions pures : testables sans navigateur. Seules Asset et Assets Master Currency sont obligatoires ;
// les autres découpages (sous-type, instrument, enveloppe, courtier, zone) n'apparaissent que si la colonne existe.

import { findColumn, latestDate, requireColumns, rowsOf, splitBy, toLabel, toNumber } from './aggregate.js'
import { amountTable, amountTotals } from './amounts.js'
import { assetParts, ringLegend } from './charts/assetDonut.js'
import { recordRows } from './charts/flowData.js'
import { splitGoals } from './charts/flowTrend.js'
import { NOT_QUOTED } from './charts/volatility.js'
import { envelopeLabel } from './charts/envelopes.js'
import { monthClosings } from './dates.js'
import { capitalize, formatAmount, formatAmountChange, formatChange, percent } from './format.js'
import { lineKeyReader, matchLines } from './lineKeys.js'
import { familyShade } from './palette.js'
import { adjustForSplits } from './splits.js'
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

/**
 * Totaux de `history` par relevé (objectifs écartés), avant la date des positions ; null si inutilisable. Un relevé étalé
 * sur plusieurs jours compte en entier, à sa dernière date (recordRows, comme Performance et Flow).
 */
function recordTotals(history, asOfIso) {
  try {
    const cols = requireColumns(history, { date: ['Date'], value: ['Assets Master Currency'] })
    const labels = [findColumn(history.columns, ['Asset']), findColumn(history.columns, ['Instrument'])].filter(Boolean)
    // Mois prochain ajouté par le serveur (positions actuelles) : ce n'est pas un relevé
    const rows = rowsOf(history).filter((row) => row[cols.date] !== history.projection?.date)
    const { totals } = splitGoals(recordRows(rows, cols.date), cols.date, cols.value, labels)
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
 * Point de départ, d'après `history` (total des actifs par date) : le relevé qui clôt le mois ou l'année d'avant
 * (monthClosings : celui du 5 janvier ferme décembre, comme sur Performance), à défaut le dernier d'avant, sinon le
 * premier relevé (avant la date des positions). Les objectifs (lignes sans Asset ni Instrument) ne sont pas des
 * relevés : ils sont écartés, comme sur le graphique de tendance de Flow.
 * La variation inclut les versements et retraits : ce n'est pas un rendement de placement.
 * Renvoie { year, month } ; chaque valeur est { fraction, amount, since } ou null si on ne peut pas la calculer.
 */
export function periodChanges(history, asOfIso, currentTotal) {
  const none = { year: null, month: null }
  if (!asOfIso || !Number.isFinite(currentTotal)) return none
  const records = recordTotals(history, asOfIso)
  if (!records) return none
  const { totals, dates } = records
  // Avec la date des positions, qui occupe son mois : les mêmes clôtures que Performance
  const closings = monthClosings([...dates, asOfIso]).filter(({ iso }) => iso !== asOfIso)
  const change = (firstMonth) => {
    const reference = closings.filter(({ key }) => key < firstMonth).pop()?.iso ?? dates[0]
    return changeSince(totals.get(reference), reference, currentTotal)
  }
  return { year: change(`${asOfIso.slice(0, 4)}-01`), month: change(asOfIso.slice(0, 7)) }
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

/** Dernier relevé de chaque ligne de `history` jusqu'au `iso` : Map clé (lineKeyReader) -> { iso, amount, quantity }. */
function lastRecords(history, iso) {
  const last = new Map()
  const [date, quantity, value] = ['Date', 'Quantity', 'Assets Master Currency'].map((name) => findColumn(history?.columns ?? [], [name]))
  if (!date || !quantity || !value) return last
  const keyOf = lineKeyReader(history.columns)
  for (const row of rowsOf(history)) {
    const [amount, units] = [toNumber(row[value]), toNumber(row[quantity])]
    if (!row[date] || row[date] > iso || !(amount > 0 && units > 0)) continue
    const key = keyOf(row)
    const held = last.get(key)
    if (held && held.iso > row[date]) continue
    const same = held?.iso === row[date] ? held : { amount: 0, quantity: 0 }
    last.set(key, { iso: row[date], amount: same.amount + amount, quantity: same.quantity + units })
  }
  return last
}

/**
 * Détail de la variation sur 24 h (`day` : { amount }) : part due aux prix des placements cotés, et le reste.
 * Prix d'une ligne la veille : `previous.prices` (prix gardés par le serveur à la synchronisation, déjà dans la devise
 * d'affichage, change compris) ; ligne : lineKeyReader de lib/lineKeys.js, la même clé que côté serveur. Part des
 * prix = somme, sur les lignes cotées (hors liquidités, immobilier, biens qui se déprécient, objets : NOT_QUOTED) qui
 * avaient un prix la veille, de quantité d'aujourd'hui × (prix d'aujourd'hui − prix de la veille) : la même mesure que
 * « Variation par sous-type », à quantités constantes. Le reste : liquidités, immobilier, dettes, achats et ventes,
 * placements nouveaux. `history` (facultatif) sert à reconnaître une division de titres depuis le dernier relevé
 * (lib/splits.js). Renvoie { prices, rest, lines } ou null (pas de 24 h, ou relevé de la veille sans prix).
 */
export function dayBreakdown(portfolio, previous, day, history = null) {
  const prices = previous?.prices
  if (!day || !prices || !Object.keys(prices).length) return null
  const instrument = findColumn(portfolio.columns, ['Instrument'])
  const quantity = findColumn(portfolio.columns, ['Quantity'])
  const value = findColumn(portfolio.columns, ['Assets Master Currency'])
  if (!instrument || !quantity || !value) return null
  const asset = findColumn(portfolio.columns, ['Asset'])
  const keyOf = lineKeyReader(portfolio.columns)
  const lower = (text) => String(text ?? '').trim().toLowerCase()
  // Lignes identiques (achats successifs) additionnées, comme line_prices côté serveur
  const lines = new Map()
  for (const row of rowsOf(portfolio)) {
    const amount = Number(row[value])
    const units = Number(row[quantity])
    if (!lower(row[instrument]) || !(amount > 0) || !(units > 0)) continue
    if (asset && NOT_QUOTED.has(lower(row[asset]))) continue
    const key = keyOf(row)
    const line = lines.get(key) ?? { amount: 0, units: 0 }
    line.amount += amount
    line.units += units
    lines.set(key, line)
  }
  let effect = 0
  let count = 0
  const before = matchLines([...lines.keys()], Object.keys(prices))
  const last = lastRecords(history, previous.date)
  const recorded = matchLines([...lines.keys()], [...last.keys()])
  for (const [key, line] of lines) {
    const kept = prices[before.get(key)]
    if (!(kept > 0)) continue // placement nouveau : dans le reste
    // Division de titres depuis le dernier relevé : le prix de la veille est ramené aux parts d'aujourd'hui
    const record = last.get(recorded.get(key))
    const points = [
      ...(record ? [{ iso: record.iso, price: record.amount / record.quantity, quantity: record.quantity }] : []),
      { iso: previous.date, price: kept, quantity: null },
      { iso: '', price: line.amount / line.units, quantity: line.units },
    ]
    const price = adjustForSplits(points)[points.length - 2][1]
    effect += line.amount - line.units * price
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
 * Anneau par sous-type (colonne Sub Asset) de « Ton patrimoine », au choix de l'anneau par type : { total, parts,
 * details, legend }, ou null sans colonne Sub Asset ou sans montant.
 * - une part par sous-type, dans la famille de son type : la couleur du type (celle de l'anneau par type, `typeParts`)
 *   pour le plus gros, des nuances pour les suivants (familyShade) ; l'anneau garde les familles ensemble, dans
 *   l'ordre des types (slot du type × 100 + rang) ; la liste va du plus gros au plus petit, le type en petit dessous ;
 * - un sous-type vide prend le nom de son type ; deux sous-types de même nom dans deux types : « nom (type) » ;
 * - un type absent de l'anneau par type (négatif en net) n'y est pas ; un type regroupé en « Autres » y garde ses
 *   sous-types, en nuances de gris ;
 * - dette d'un bien, par le compte commun : dans une même enveloppe (colonne Envelope, Account dans la feuille) et un même
 *   type d'actif, un sous-type dont le net est négatif (« euro » : prêts de la maison, plus-value comprise) suit le
 *   plus gros sous-type positif de ce compte (property, vehicule…) : toutes ses lignes de ce compte y sont comptées,
 *   en brut comme en net (le même partage dans les deux modes) ;
 * - en net, un prêt resté à part (sans compte commun avec un bien) est retiré de son sous-type s'il a des actifs, sinon
 *   du plus gros sous-type du même type dans la même enveloppe, sinon du plus gros sous-type du type : le total reste
 *   celui de l'anneau par type ; un sous-type que son prêt rend négatif ou nul est écarté ;
 * - infobulle : les positions du sous-type (instrument et enveloppe, prêts compris en net), comme l'anneau par type.
 * `rows` : lignes déjà en brut ou en net (amountTable), comme l'anneau par type ; `netRows` : les mêmes lignes en net
 * (même ordre), pour reconnaître les sous-types de dettes.
 */
export function subAssetRing(rows, columns, assetColumn, valueColumn, typeParts, netRows = rows) {
  const sub = findColumn(columns, ['Sub Asset'])
  if (!sub) return null
  const instrument = findColumn(columns, ['Instrument'])
  const envelope = findColumn(columns, ['Envelope'])
  const partOf = new Map(typeParts.map((part) => [part.name.toLowerCase(), part]))
  const others = typeParts.find((part) => part.name === t('data.others')) ?? null

  const typeOf = (row) => toLabel(row[assetColumn], t('data.unknown'))
  const subOf = (row) => toLabel(row[sub], '') || capitalize(typeOf(row))
  const placeOf = (row) => (envelope ? toLabel(row[envelope], '') : '')

  // Dettes d'un bien par le compte commun : net de chaque sous-type, compte par compte et type par type ; dans un compte,
  // un sous-type négatif suit le plus gros sous-type positif (« type|compte|sous-type » -> nom du sous-type suivi)
  const nets = new Map() // « type|compte » -> sous-type -> { label, net }
  for (const row of netRows) {
    const place = placeOf(row).toLowerCase()
    if (!place) continue
    const key = `${typeOf(row).toLowerCase()}|${place}`
    const subs = nets.get(key) ?? new Map()
    nets.set(key, subs)
    const label = subOf(row)
    const entry = subs.get(label.toLowerCase()) ?? { label, net: 0 }
    entry.net += toNumber(row[valueColumn])
    subs.set(label.toLowerCase(), entry)
  }
  const follows = new Map()
  for (const [key, subs] of nets) {
    const owner = [...subs.values()].filter((entry) => entry.net > 0).sort((a, b) => b.net - a.net)[0]
    if (!owner) continue
    for (const entry of subs.values()) if (entry.net < 0) follows.set(`${key}|${entry.label.toLowerCase()}`, owner.label)
  }

  // type -> { name, subs: sous-type -> { label, amount, envelopes: enveloppe -> montant, positions }, loans }
  const types = new Map()
  for (const row of rows) {
    const amount = toNumber(row[valueColumn])
    if (!amount) continue
    const typeName = typeOf(row)
    const typeKey = typeName.toLowerCase()
    const place = placeOf(row)
    const own = subOf(row)
    const label = follows.get(`${typeKey}|${place.toLowerCase()}|${own.toLowerCase()}`) ?? own
    const name = instrument ? toLabel(row[instrument], t('data.unknown')) : own
    const position = place ? `${name} (${envelopeLabel(place)})` : name
    const type = types.get(typeKey) ?? { name: typeName, subs: new Map(), loans: [] }
    types.set(typeKey, type)
    if (amount < 0) {
      type.loans.push({ key: label.toLowerCase(), place: place.toLowerCase(), position, amount })
      continue
    }
    const entry = type.subs.get(label.toLowerCase()) ?? { label, amount: 0, envelopes: new Map(), positions: new Map() }
    entry.amount += amount
    entry.envelopes.set(place.toLowerCase(), (entry.envelopes.get(place.toLowerCase()) ?? 0) + amount)
    entry.positions.set(position, (entry.positions.get(position) ?? 0) + amount)
    type.subs.set(label.toLowerCase(), entry)
  }

  const found = []
  for (const [typeKey, type] of types) {
    const typePart = partOf.get(typeKey) ?? others
    if (!typePart || !type.subs.size) continue // type écarté de l'anneau par type (négatif en net), ou sans actif
    // Prêts : retirés du sous-type qu'ils financent (même sous-type, sinon même enveloppe, sinon le plus gros)
    const biggest = (list) => list.sort((a, b) => b.amount - a.amount)[0]
    for (const loan of type.loans) {
      const target =
        type.subs.get(loan.key) ??
        biggest([...type.subs.values()].filter((entry) => entry.envelopes.has(loan.place))) ??
        biggest([...type.subs.values()])
      target.amount += loan.amount
      target.positions.set(loan.position, (target.positions.get(loan.position) ?? 0) + loan.amount)
    }
    const subs = [...type.subs.values()].filter((entry) => entry.amount > 0).sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label, 'fr'))
    subs.forEach((entry, index) => found.push({ entry, index, typePart, typeName: capitalize(type.name) }))
  }
  const total = found.reduce((sum, item) => sum + item.entry.amount, 0)
  if (!(total > 0)) return null

  // Deux sous-types de même nom dans deux types : le type entre parenthèses
  const count = new Map()
  for (const { entry } of found) count.set(entry.label.toLowerCase(), (count.get(entry.label.toLowerCase()) ?? 0) + 1)
  const parts = []
  const details = {}
  for (const { entry, index, typePart, typeName } of found) {
    const name = count.get(entry.label.toLowerCase()) > 1 ? `${entry.label} (${typeName})` : entry.label
    parts.push({
      name,
      value: entry.amount,
      share: entry.amount / total,
      color: familyShade(typePart.color, index),
      slot: typePart.slot * 100 + index,
      hint: name.toLowerCase() === typeName.toLowerCase() ? '' : typeName,
    })
    const positions = [...entry.positions].sort((a, b) => b[1] - a[1]).map(([label, amount]) => ({ label, amount }))
    const alone = positions.length === 1 && positions[0].label.toLowerCase() === entry.label.toLowerCase()
    if (!alone) details[name] = { groups: [{ label: '', amount: entry.amount, positions }] }
  }
  return { total, parts, details, legend: ringLegend(parts) }
}

/** Parts de l'anneau, détail de leur infobulle et liste à côté, pour des lignes déjà en brut ou en net. */
function ringOf(entries, total, rows, columns, assetColumn, valueColumn) {
  const parts = assetParts(entries, total)
  return { total, parts, details: typeDetails(rows, columns, assetColumn, valueColumn, parts), legend: ringLegend(parts) }
}

/**
 * Anneau des sous-types de `portfolio` (subAssetRing), brut ou net (`mode`), aux couleurs de son anneau par type :
 * celui des patrimoines financier et d'usage de Snapshot (lib/usageRings.js). null sans colonne Asset,
 * Assets Master Currency ou Sub Asset, ou sans rien de positif.
 */
export function assetSubRing(portfolio, mode = 'gross') {
  if (!portfolio) return null
  const asset = findColumn(portfolio.columns, ['Asset'])
  const value = findColumn(portfolio.columns, ['Assets Master Currency'])
  if (!asset || !value) return null
  const rows = rowsOf(amountTable(portfolio, mode))
  const { entries, total } = splitBy(rows, asset, value)
  if (!entries.length || !(total > 0)) return null
  const netRows = mode === 'net' ? rows : rowsOf(amountTable(portfolio, 'net'))
  return subAssetRing(rows, portfolio.columns, asset, value, assetParts(entries, total), netRows)
}

/**
 * Anneau des types d'actifs de `portfolio`, brut ou net (`mode`) : celui de Snapshot, repris par Allocation > Classic
 * (components/AssetRing.vue). Renvoie { total, parts, details, legend }, ou null sans colonne Asset ou
 * Assets Master Currency, ou sans aucun type positif. En net, un type négatif est écarté (relevé par collectDropped).
 */
export function assetRing(portfolio, mode = 'gross') {
  if (!portfolio) return null
  const asset = findColumn(portfolio.columns, ['Asset'])
  const value = findColumn(portfolio.columns, ['Assets Master Currency'])
  if (!asset || !value) return null
  const rows = rowsOf(amountTable(portfolio, mode))
  const { entries, total } = splitBy(rows, asset, value)
  if (!entries.length || !(total > 0)) return null
  return ringOf(entries, total, rows, portfolio.columns, asset, value)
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

  const dateColumn = findColumn(portfolio.columns, ['Date'])
  const asOf = (dateColumn && latestDate(rows, dateColumn)) || today

  const current = mode === 'net' ? net : gross // point d'arrivée des variations
  const day = dayChange(portfolio.previous_day, mode, current)

  // Anneau des types d'actifs (mêmes couleurs que partout sur le site), le même que sur Allocation > Classic
  const { parts, details, legend } = ringOf(entries, total, rows, portfolio.columns, cols.asset, cols.value)
  // Le même patrimoine par sous-type (au choix sur la page), en nuances de la couleur de chaque type ; null sans Sub Asset
  const netRows = mode === 'net' ? rows : rowsOf(amountTable(portfolio, 'net'))
  const subRing = subAssetRing(rows, portfolio.columns, cols.asset, cols.value, parts, netRows)

  return {
    asOf,
    mode,
    total,
    gross,
    net,
    liabilities,
    parts,
    details,
    legend,
    subRing,
    changes: {
      ...(history ? periodChanges(amountTable(history, mode), asOf, current) : { year: null, month: null }),
      day,
      dayDetail: dayBreakdown(portfolio, portfolio.previous_day, day, history), // détail du 24 h : prix des placements cotés et le reste
      custom: history ? customChange(amountTable(history, mode), asOf, current, since) : null,
    },
  }
}
