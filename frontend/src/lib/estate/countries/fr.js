// France (Models > Estate, comparaison par pays) : les droits sont ceux de `succession` (lib/estate.js), qui suit déjà
// les règles françaises. Montants en euros.

export default {
  code: 'FR',
  currency: 'EUR',
  /** Droits de chaque héritier (euros) : { clé: droits }, d'après le résultat de `succession`. */
  heirTaxes(result) {
    return Object.fromEntries(result.heirs.map((heir) => [heir.key, heir.tax]))
  },
}
