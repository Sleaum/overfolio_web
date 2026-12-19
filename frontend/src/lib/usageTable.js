// Snapshot, « Ce qui compte comme patrimoine d'usage » (components/UsageSplit.vue) : le tableau type d'actif par type
// d'actif, et dessous, en retrait, sous-type par sous-type, chacun avec son montant et son choix, financier ou usage.
// Les lignes qui suivent un bien d'usage (son prêt, son apport, sa plus-value, rangés dans le même compte : usageOwner
// de lib/usageWealth.js) comptent avec ce bien, et sont nommées sous lui. Le choix se garde par paire
// « type d'actif › sous-type » (setUsagePairs) : choisir un type d'actif choisit tous ses sous-types.

import { findColumn, rowsOf, toLabel, toNumber } from './aggregate.js'
import { amountTable } from './amounts.js'
import { DEFAULT_USAGE, isUsagePair, usageOwner } from './usageWealth.js'

const plain = (text) =>
  String(text ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

// Types d'actifs qui sont d'habitude des placements ou des liquidités : les mettre en usage mérite une remarque
const LIQUID = ['fiat', 'cash', 'equity', 'crypto', 'commodit', 'bond', 'oblig', 'future', 'monetaire']
const DEFAULT_KEYS = new Set(DEFAULT_USAGE.map(plain))

/** Choix habituel d'un sous-type : 'usage' (résidence, véhicule…), 'financial' (placements, liquidités) ou null. */
export function usualSide(asset, sub) {
  if (DEFAULT_KEYS.has(plain(sub)) || plain(asset) === 'depreciating') return 'usage'
  if (LIQUID.some((word) => plain(asset).includes(word))) return 'financial'
  return null
}

const SHOWN = 3 // exemples d'instruments par sous-type, puis « … »

/**
 * Tableau du choix, d'après `portfolio`, la liste `names` du profil et le bouton Brut / Net (`mode`) :
 *   { assets: [{ asset, amount, side, subs: [...] }], total, financial, usage, counts: { financial, usage } }
 * `side` d'un type d'actif : 'financial', 'usage' ou 'mixed' (ses sous-types ne sont pas tous du même côté).
 * Un sous-type : { asset, sub, amount, side, count (ses lignes), examples, more, linked: { count, envelope, names } | null,
 * usual, warn }. Types et sous-types du plus gros au plus petit. null sans colonne Sub Asset.
 */
export function usageTable(portfolio, names, mode = 'net') {
  if (!portfolio) return null
  const columns = portfolio.columns ?? []
  const subCol = findColumn(columns, ['Sub Asset'])
  const value = findColumn(columns, ['Assets Master Currency'])
  if (!subCol || !value) return null
  const assetCol = findColumn(columns, ['Asset'])
  const instrumentCol = findColumn(columns, ['Instrument'])
  const envelopeCol = findColumn(columns, ['Envelope'])
  const ownerOf = usageOwner(portfolio, names)
  const amounts = rowsOf(amountTable(portfolio, mode === 'net' ? 'net' : 'gross'))

  const groups = new Map()
  const groupOf = (asset, sub) => {
    const key = `${plain(asset)}›${plain(sub)}`
    if (!groups.has(key)) groups.set(key, { asset, sub, amount: 0, own: [], linked: [] })
    return groups.get(key)
  }
  rowsOf(portfolio).forEach((row, i) => {
    const asset = assetCol ? toLabel(row[assetCol], '') : ''
    const sub = toLabel(row[subCol], '')
    const amount = toNumber(amounts[i]?.[value]) || 0
    const line = {
      instrument: instrumentCol ? toLabel(row[instrumentCol], '') : '',
      envelope: envelopeCol ? toLabel(row[envelopeCol], '') : '',
      amount,
    }
    const owner = ownerOf(row)
    // Une ligne qui suit un autre bien (règles 2 et 3) compte avec lui
    const follows = owner && `${plain(owner.asset)}›${plain(owner.sub)}` !== `${plain(asset)}›${plain(sub)}`
    const group = follows ? groupOf(owner.asset, owner.sub) : groupOf(asset, sub)
    group.amount += amount
    ;(follows ? group.linked : group.own).push(line)
  })

  const assets = new Map()
  for (const group of groups.values()) {
    const side = isUsagePair(names, group.asset, group.sub) ? 'usage' : 'financial'
    const usual = usualSide(group.asset, group.sub)
    // Exemples : les instruments du sous-type, du plus gros au plus petit, sans doublon
    const instruments = [...new Set([...group.own].sort((a, b) => b.amount - a.amount).map((line) => line.instrument).filter(Boolean))]
    const envelopes = [...new Set(group.linked.map((line) => line.envelope))]
    const item = {
      asset: group.asset,
      sub: group.sub,
      amount: group.amount,
      side,
      count: group.own.length,
      examples: instruments.slice(0, SHOWN),
      more: instruments.length > SHOWN,
      linked: group.linked.length
        ? { count: group.linked.length, envelope: envelopes.length === 1 ? envelopes[0] : '', names: [...new Set(group.linked.map((line) => line.instrument).filter(Boolean))] }
        : null,
      usual,
      warn: usual !== null && usual !== side,
    }
    const key = plain(group.asset)
    if (!assets.has(key)) assets.set(key, { asset: group.asset, amount: 0, subs: [] })
    const entry = assets.get(key)
    entry.amount += item.amount
    entry.subs.push(item)
  }

  let financial = 0
  let usage = 0
  const counts = { financial: 0, usage: 0 }
  const list = [...assets.values()]
    .map((entry) => {
      entry.subs.sort((a, b) => b.amount - a.amount)
      const sides = new Set(entry.subs.map((item) => item.side))
      for (const item of entry.subs) {
        if (item.side === 'usage') usage += item.amount
        else financial += item.amount
        counts[item.side] += 1
      }
      return { ...entry, side: sides.size > 1 ? 'mixed' : [...sides][0] }
    })
    .sort((a, b) => b.amount - a.amount)
  return { assets: list, total: financial + usage, financial, usage, counts }
}
