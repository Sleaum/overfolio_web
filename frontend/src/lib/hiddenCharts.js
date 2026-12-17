// Éléments masqués pour tous, choisis par le propriétaire sur les pages « Chart visibility » (/owner/charts),
// « Simulation visibility », « Models visibility » et « Resources visibility » (/owner/simulation, /owner/models,
// /owner/resources ; catalogues dans lib/chartCatalog.js) : graphiques de Charts, de Simulation et de Models,
// rubriques des pages de Resources. Une seule liste pour tout. La liste vient du serveur avec la session
// (GET /api/auth/me/, hidden_charts : session.hiddenCharts) et s'enregistre avec PUT /api/owner/charts/ (backend/ownerpanel).
// Identifiant d'un graphique : le slug de sa page /charts/<slug> quand il en a une, sinon « page-graphique »
// (performance-wealth, strategy-sector…) ; Simulation et Models : « rubrique-page-graphique »
// (simulation-monteCarlo-fan, models-classic-pies…) ; Resources : resources-<actif>-<format> (resources-stocks-book).
// Toutes les périodes de volatilité partagent l'identifiant « volatility ».

import { session } from './auth.js'
import { monthsOfSlug } from './charts/volatility.js'

/** Identifiant commun à toutes les périodes du graphique de volatilité (/charts/volatility-<n>-months…). */
export const VOLATILITY_ID = 'volatility'

/** Identifiant d'une rubrique (format : livres, vidéos…) d'une page de Resources. */
export const resourceSectionId = (asset, format) => `resources-${asset}-${format}`

/** Identifiant de visibilité d'un graphique qui a sa page /charts/<slug>. */
export const chartIdOf = (slug) => (monthsOfSlug(slug) !== null ? VOLATILITY_ID : String(slug))

/** Vrai si le graphique `id` est affiché (rien n'est masqué tant que la session n'est pas lue). */
export const isChartVisible = (id) => !session.hiddenCharts.includes(id)

/** Vrai si le graphique de la page /charts/<slug> est affiché. */
export const isSlugVisible = (slug) => isChartVisible(chartIdOf(slug))

/** Garde seulement les spécifications de graphiques affichées (ChartGroup, menu, liens précédent et suivant, PDF). */
export const visibleSpecs = (specs) => specs.filter((spec) => isSlugVisible(spec.slug))
