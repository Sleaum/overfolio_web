// Graphiques masqués pour tous, choisis par le propriétaire sur la page « Chart visibility » (/owner/charts,
// views/OwnerChartsPage.vue, catalogue dans lib/chartCatalog.js). La liste vient du serveur avec la session
// (GET /api/auth/me/, hidden_charts : session.hiddenCharts) et s'enregistre avec PUT /api/owner/charts/ (backend/ownerpanel).
// Identifiant d'un graphique : le slug de sa page /charts/<slug> quand il en a une, sinon « page-graphique »
// (performance-wealth, strategy-sector…). Toutes les périodes de volatilité partagent l'identifiant « volatility ».

import { session } from './auth.js'
import { monthsOfSlug } from './charts/volatility.js'

/** Identifiant commun à toutes les périodes du graphique de volatilité (/charts/volatility-<n>-months…). */
export const VOLATILITY_ID = 'volatility'

/** Identifiant de visibilité d'un graphique qui a sa page /charts/<slug>. */
export const chartIdOf = (slug) => (monthsOfSlug(slug) !== null ? VOLATILITY_ID : String(slug))

/** Vrai si le graphique `id` est affiché (rien n'est masqué tant que la session n'est pas lue). */
export const isChartVisible = (id) => !session.hiddenCharts.includes(id)

/** Vrai si le graphique de la page /charts/<slug> est affiché. */
export const isSlugVisible = (slug) => isChartVisible(chartIdOf(slug))

/** Garde seulement les spécifications de graphiques affichées (ChartGroup, menu, liens précédent et suivant, PDF). */
export const visibleSpecs = (specs) => specs.filter((spec) => isSlugVisible(spec.slug))
