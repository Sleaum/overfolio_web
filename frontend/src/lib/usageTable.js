// « Ce qui compte comme patrimoine d'usage », sous le menu de Charts (components/UsageMenuSettings.vue) : type d'actif par
// type d'actif, et dessous, en retrait, sous-type par sous-type, chacun avec son montant et son choix, financier ou usage.
// Chaque sous-type garde sa ligne. Un sous-type qui suit un bien d'usage sans avoir été choisi (son prêt, son apport,
// sa plus-value rangés dans le même compte : usageOwner de lib/usageWealth.js) compte en usage et le dit (« Suit
// property ») ; le mettre en financier le détache. Le choix se garde par paire « type d'actif › sous-type »
// (setUsagePairs) : choisir un type d'actif choisit tous ses sous-types.

import { findColumn, rowsOf, toLabel, toNumber } from './aggregate.js'
import { amountTable } from './amounts.js'
import { DEFAULT_USAGE, usageOwner } from './usageWealth.js'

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
 * Un sous-type : { asset, sub, amount, side ('mixed' quand une partie seulement de ses lignes suit un bien), count (ses
 * lignes), examples, more, follows: { sub, envelope, part } | null (le bien qu'il suit sans avoir été choisi), byDefault
 * ('ticker' : ticker sans cotation, 'type' : depreciating ; d'usage sans avoir été choisi, sinon null), usual, warn }. Types et sous-types du plus gros au plus petit. null sans colonne Sub Asset.
 */
export function usageTable(portfolio, names, mode = 'net') {
  if (!portfolio) return null
  const columns = portfolio.columns ?? []
  const subCol = findColumn(columns, ['Sub Asset'])
  const value = findColumn(columns, ['Assets Master Currency'])
  if (!subCol || !value) return null
  const assetCol = findColumn(columns, ['Asset'])
  const instrumentCol = findColumn(columns, ['Instrument'])
  const ownerOf = usageOwner(portfolio, names)
  const amounts = rowsOf(amountTable(portfolio, mode === 'net' ? 'net' : 'gross'))

  // Un groupe par paire (type d'actif, sous-type) telle qu'écrite : chaque sous-type garde sa ligne
  const groups = new Map()
  rowsOf(portfolio).forEach((row, i) => {
    const asset = assetCol ? toLabel(row[assetCol], '') : ''
    const sub = toLabel(row[subCol], '')
    const key = `${plain(asset)}›${plain(sub)}`
    if (!groups.has(key)) groups.set(key, { asset, sub, key, lines: [] })
    const owner = ownerOf(row)
    groups.get(key).lines.push({
      instrument: instrumentCol ? toLabel(row[instrumentCol], '') : '',
      amount: toNumber(amounts[i]?.[value]) || 0,
      usage: owner !== null,
      // Le bien suivi, quand ce n'est pas la ligne elle-même (règles 2 et 3)
      follows: owner && (owner.how === 'place' || owner.how === 'line') && `${plain(owner.asset)}›${plain(owner.sub)}` !== key ? owner : null,
      // D'usage par défaut, sans avoir été choisi : ticker sans cotation (règle 4) ou type depreciating (règle 5)
      byDefault: owner?.how === 'ticker' || owner?.how === 'type' ? owner.how : null,
    })
  })

  const assets = new Map()
  for (const group of groups.values()) {
    const sum = (lines) => lines.reduce((total, line) => total + line.amount, 0)
    const usageLines = group.lines.filter((line) => line.usage)
    const side = usageLines.length === group.lines.length ? 'usage' : usageLines.length ? 'mixed' : 'financial'
    const following = group.lines.find((line) => line.follows)?.follows ?? null
    const usual = usualSide(group.asset, group.sub)
    // Exemples : les instruments du sous-type, du plus gros au plus petit, sans doublon
    const instruments = [...new Set([...group.lines].sort((a, b) => b.amount - a.amount).map((line) => line.instrument).filter(Boolean))]
    const item = {
      asset: group.asset,
      sub: group.sub,
      amount: sum(group.lines),
      usageAmount: sum(usageLines),
      side,
      count: group.lines.length,
      examples: instruments.slice(0, SHOWN),
      more: instruments.length > SHOWN,
      follows: following ? { sub: following.sub, asset: following.asset, envelope: following.envelope, part: side === 'mixed' } : null,
      // Compté en usage par défaut, sans avoir été choisi (règles 4 et 5 de usageOwner) : 'ticker', 'type' ou null
      byDefault: following ? null : (group.lines.find((line) => line.byDefault)?.byDefault ?? null),
      usual,
      warn: usual !== null && side !== 'mixed' && usual !== side,
    }
    const assetKey = plain(group.asset)
    if (!assets.has(assetKey)) assets.set(assetKey, { asset: group.asset, amount: 0, subs: [] })
    const entry = assets.get(assetKey)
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
        usage += item.usageAmount
        financial += item.amount - item.usageAmount
        if (item.side !== 'mixed') counts[item.side] += 1
      }
      return { ...entry, side: sides.size > 1 ? 'mixed' : [...sides][0] }
    })
    .sort((a, b) => b.amount - a.amount)
  return { assets: list, total: financial + usage, financial, usage, counts }
}
