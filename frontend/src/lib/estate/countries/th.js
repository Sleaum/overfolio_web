// Thaïlande (Models > Estate, comparaison par pays) : l'impôt est payé par chaque héritier, seulement sur ce qu'il
// reçoit d'un même défunt au-delà de 100 millions de bahts, à 5 % pour les descendants et ascendants, 10 % pour les
// autres ; le conjoint marié est exonéré (un partenaire de PACS n'est pas un conjoint). Pas de réserve ni
// d'abattement à la française : la même répartition qu'en France est taxée. L'assurance vie est comptée avec le reste.
// Montants en bahts (règle th.inheritance de lib/estateRules.js).

import { rule } from '../../estateRules.js'

export default {
  code: 'TH',
  currency: 'THB',
  /**
   * Impôt de chaque héritier, en bahts : { clé: impôt }. `toLocal(eur)` : euros -> bahts (null sans taux) ;
   * `options` : { date, proposed } pour les règles.
   */
  heirTaxes(result, toLocal, options) {
    const law = rule('th.inheritance', options)
    return Object.fromEntries(
      result.heirs.map((heir) => {
        if (heir.kind === 'spouse') return [heir.key, 0]
        const received = toLocal(heir.received + heir.insurance) ?? 0
        const rate = heir.kind === 'child' ? law.family : law.others
        return [heir.key, Math.max(0, received - law.threshold) * rate]
      }),
    )
  },
}
