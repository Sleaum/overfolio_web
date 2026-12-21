// Snapshot, bloc « Ton patrimoine » : patrimoine financier et patrimoine d'usage côte à côte (components/UsageSplit.vue
// et UsageSummary.vue). Les deux parts se lisent avec les règles de lib/usageWealth.js (withoutUsage, splitUsage) :
// ce qui reste sans l'usage est le financier, le reste est l'usage. Chaque part a son anneau, par type d'actif (assetRing
// de lib/snapshot.js) ou par sous-type (assetSubRing : la dette d'un bien le suit par le compte commun), comme l'anneau
// du bloc et avec ses couleurs, brut ou net selon le bouton.

import { assetRing, assetSubRing } from './snapshot.js'
import { splitUsage, withoutUsage } from './usageWealth.js'

/**
 * { financial, usage, total, shares: { financial, usage } | null, rings: { financial, usage } } ; null sans colonne
 * Sub Asset. `shares` : parts du total, seulement si les deux montants sont positifs ou nuls (en net, un usage négatif
 * — prêt plus gros que le bien — ne se dit pas en part). Un anneau vaut null quand sa part n'a rien de positif.
 * `by` : 'asset' (anneaux par type d'actif) ou 'sub' (par sous-type), le choix de l'anneau du bloc.
 */
export function usageRings(portfolio, names, mode = 'net', by = 'asset') {
  const split = splitUsage(portfolio, names, mode)
  if (!split) return null
  const financialTable = withoutUsage(portfolio, names)
  const kept = new Set(financialTable.rows)
  const usageTable = { ...portfolio, rows: portfolio.rows.filter((row) => !kept.has(row)) }
  const total = split.financial + split.usage
  const ringOf = (table) => (by === 'sub' && assetSubRing(table, mode)) || assetRing(table, mode)
  const shares = split.financial >= 0 && split.usage >= 0 && total > 0 ? { financial: split.financial / total, usage: split.usage / total } : null
  return {
    financial: split.financial,
    usage: split.usage,
    subtypes: split.subtypes,
    total,
    shares,
    rings: {
      financial: ringOf(financialTable),
      usage: usageTable.rows.length ? ringOf(usageTable) : null,
    },
  }
}
