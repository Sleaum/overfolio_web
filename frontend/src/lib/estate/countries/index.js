// Pays connus de Models > Estate (comparaison par pays, components/estate/EstateCountries.vue). Chaque pays est un
// module avec la même interface : { code, currency, heirTaxes(result, toLocal, options) } -> impôt de chaque héritier,
// dans la devise du pays. Ajouter un pays : un fichier ici, ses règles dans lib/estateRules.js, ses textes dans les
// fichiers de langue (estatePage.countries.names.<code>) et le code dans le schéma du profil (countries).

import fr from './fr.js'
import th from './th.js'

export const COUNTRIES = [fr, th]
export const COUNTRY_CODES = COUNTRIES.map((country) => country.code)

/**
 * Qui taxe chaque héritier, selon les pays de résidence (`places` : { me, spouse, 'child-0'… }, 'FR' par défaut) :
 * { clé: { FR: bool, TH: bool } }. La France taxe tout si tu vis en France, ou ce que reçoit un héritier qui y vit
 * (6 ans sur les 10 derniers) ; sinon seulement tes biens situés en France (non suivis ici). La Thaïlande taxe tout ce
 * que reçoit un héritier qui y vit ; sinon seulement les biens situés en Thaïlande (non suivis ici).
 */
export function whoTaxes(heirs, places = {}) {
  const me = places.me ?? 'FR'
  return Object.fromEntries(
    heirs.map((heir) => {
      const home = places[heir.key] ?? 'FR'
      return [heir.key, { FR: me === 'FR' || home === 'FR', TH: home === 'TH' }]
    }),
  )
}
