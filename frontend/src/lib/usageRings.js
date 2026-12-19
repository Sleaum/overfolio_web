// Snapshot, bloc « Ton patrimoine » : patrimoine financier et patrimoine d'usage côte à côte (components/UsageSplit.vue
// et UsageSummary.vue). Les deux parts se lisent avec les règles de lib/usageWealth.js (withoutUsage, splitUsage) :
// ce qui reste sans l'usage est le financier, le reste est l'usage. Chaque part a son anneau par type d'actif (assetRing
// de lib/snapshot.js : mêmes couleurs que l'anneau du bloc), brut ou net selon le bouton.

import { assetRing } from './snapshot.js'
import { splitUsage, withoutUsage } from './usageWealth.js'

/**
 * { financial, usage, total, shares: { financial, usage } | null, rings: { financial, usage } } ; null sans colonne
 * Sub Asset. `shares` : parts du total, seulement si les deux montants sont positifs ou nuls (en net, un usage négatif
 * — prêt plus gros que le bien — ne se dit pas en part). Un anneau vaut null quand sa part n'a rien de positif.
 */
export function usageRings(portfolio, names, mode = 'net') {
  const split = splitUsage(portfolio, names, mode)
  if (!split) return null
  const financialTable = withoutUsage(portfolio, names)
  const kept = new Set(financialTable.rows)
  const usageTable = { ...portfolio, rows: portfolio.rows.filter((row) => !kept.has(row)) }
  const total = split.financial + split.usage
  const shares = split.financial >= 0 && split.usage >= 0 && total > 0 ? { financial: split.financial / total, usage: split.usage / total } : null
  return {
    financial: split.financial,
    usage: split.usage,
    subtypes: split.subtypes,
    total,
    shares,
    rings: {
      financial: assetRing(financialTable, mode),
      usage: usageTable.rows.length ? assetRing(usageTable, mode) : null,
    },
  }
}
