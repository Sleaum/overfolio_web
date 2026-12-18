// Types partagés par src/lib/, écrits en JSDoc. vue-tsc les vérifie au build (tsconfig.lib.json, checkJs) ;
// ce fichier n'a aucun effet à l'exécution. Ailleurs : /** @import { Table, Row } from './types.js' */

/**
 * Une ligne de la feuille : { nom de colonne: valeur de la cellule }.
 * @typedef {Record<string, any>} Row
 */

/**
 * Un onglet tel que le renvoie GET /api/data/<onglet>/ (getTable de lib/api.js, useTable). Seuls `columns` et `rows`
 * sont sûrs d'être là : les tests et l'aperçu de l'accueil construisent des tables réduites.
 * @typedef {object} Table
 * @property {string} [name] nom de l'onglet (portfolio, history…)
 * @property {string[]} [columns] colonnes, dans l'ordre de la feuille
 * @property {Row[]} [rows]
 * @property {number} [row_count]
 * @property {string | null} [synced_at] date ISO de la dernière synchronisation
 * @property {string} [currency] devise des montants dans la feuille
 * @property {string} [display_currency] devise des montants de cette réponse
 * @property {string[]} [computed_columns] colonnes de devises calculées par le site (EUR, USD…)
 * @property {string[]} [currencies_available]
 * @property {number} [unconverted_rows] lignes sans taux de change, montants vidés
 * @property {{ date: string, rows: Row[], unconverted: number, source_date: string } | null} [projection]
 * @property {{ date: string, assets: number, liabilities: number } | null} [previous_day]
 * @property {Record<string, 'date' | 'amount' | 'number' | 'text'>} [types] (absent avec values=raw) type des colonnes connues
 * @property {Record<string, string>} [sheet_names] (absent avec values=raw) { colonne : nom dans la feuille }
 * @property {number} [invalid_cells] (absent avec values=raw) cellules remplies mais illisibles, envoyées vides
 */

/**
 * Une ligne d'infobulle (tooltipHtml de lib/chartTheme.js).
 * @typedef {object} TooltipRow
 * @property {string} [color] pastille de la série
 * @property {string} label
 * @property {string} value valeur déjà formatée
 * @property {boolean} [strong] en gras (total)
 * @property {boolean} [heading] libellé en gras (titre d'un sous-groupe)
 * @property {boolean} [indent] décalée, valeur en maigre (détail d'un sous-groupe)
 * @property {boolean} [gap] espace avant (début d'un sous-groupe)
 */

export {}
