// Models > Estate, « Montages » (components/estate/EstateStructures.vue) : ce que rapportent, en droits, une SCI ou une
// société civile de portefeuille dont tu donnes la nue-propriété des parts, face à leur coût annuel. Le trust n'a pas
// de calcul : vu de France, il est taxé au barème selon le lien de parenté (60 % sinon), il ne fait pas économiser de
// droits. Une information chiffrée, pas un conseil. Fonctions pures, testées dans tests/estateStructures.test.js.

import { bracketTax, succession, usufructShare } from './estate.js'
import { rule } from './estateRules.js'

/** Montages présentés, dans l'ordre ; ceux qui ont un calcul. */
export const STRUCTURES = ['sci', 'holding', 'trust']
export const COMPUTED = ['sci', 'holding']

/**
 * Donner aujourd'hui la nue-propriété des parts d'une société qui détient `amount` (en euros) de ta succession, à
 * parts égales entre tes enfants, en gardant l'usufruit (et ses revenus). La donation est taxée sur la nue-propriété
 * (article 669 selon `donorAge`), après l'abattement encore libre de chacun ; à ton décès, l'usufruit rejoint la
 * nue-propriété sans droits. On suppose un décès dans les 15 ans : l'abattement pris par la donation manque à la
 * succession. Renvoie { usufruct, bare (valeur donnée), giftTax, before (droits sans montage), after (droits de la
 * succession avec), saving } ; null sans enfant, sans âge ou sans montant.
 */
export function bareGiftSaving(params, { amount, donorAge }) {
  const count = params.children?.length ?? 0
  if (!count || donorAge === null || donorAge === undefined || !(amount > 0)) return null
  const options = { date: params.today, proposed: params.proposed }
  const placed = Math.min(amount, Math.max(0, params.estate))
  const usufruct = usufructShare(donorAge, options)
  const each = (placed * (1 - usufruct)) / count
  const allowance = rule('fr.directLine.allowance', options)
  const brackets = rule('fr.directLine.brackets', options)
  const used = { ...(params.allowanceUsed ?? {}) }
  let giftTax = 0
  params.children.forEach((child, index) => {
    const key = `child-${index}`
    const free = Math.max(0, allowance - (used[key] ?? 0))
    giftTax += bracketTax(Math.max(0, each - free), brackets)
    used[key] = (used[key] ?? 0) + Math.min(each, free)
  })
  const before = succession(params)
  const estate = params.estate - placed
  const after = succession({ ...params, estate, residence: Math.min(params.residence ?? 0, Math.max(0, estate)), dutreil: Math.min(params.dutreil ?? 0, Math.max(0, estate)), allowanceUsed: used })
  if (!before.heirs || (!after.heirs && after.reason !== 'noEstate')) return null
  const afterTax = after.heirs ? after.tax : 0
  return { usufruct, bare: each * count, giftTax, before: before.tax, after: afterTax, saving: before.tax - giftTax - afterTax }
}

/** Années que l'économie de droits paie au coût annuel du montage (null : pas de coût ou pas d'économie). */
export function paidYears(saving, cost) {
  if (!(cost > 0) || !(saving > 0)) return null
  return saving / cost
}
