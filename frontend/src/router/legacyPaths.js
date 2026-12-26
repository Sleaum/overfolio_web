// Anciennes adresses des pages -> nouvelles. Convention : l'adresse reprend le nom anglais du menu (i18n/menu.js), en
// minuscules avec des tirets, sous sa rubrique (/charts/flow, /plan/projection…). /newpage ne change pas (CLAUDE.md).
//
// Seule source des redirections :
// - le routeur (router/index.ts) les applique dans le navigateur, y compris avec le serveur de développement ;
// - nginx/default.conf et frontend/nginx.conf en ont une copie, en redirections permanentes (301), réécrite par
//   `npm run redirects` (scripts/redirects.js) ; tests/redirects.test.js vérifie qu'elle est à jour.
// Une ancienne adresse reste ici tant qu'un favori ou un lien partagé peut encore y mener : ne pas en retirer.

/** Pages : ancienne adresse -> nouvelle. La requête (?…) et l'ancre (#…) sont gardées. */
export const LEGACY_PAGES = {
  '/sheet': '/googlesheet',
  '/source': '/googlesheet',
  '/echart': '/charts',
  '/graphiques': '/charts',
  '/portfolio-flow': '/charts/flow',
  '/portfolio-snapshot': '/charts/snapshot',
  '/strategie': '/charts/strategy',
  '/enveloppes': '/charts/envelopes',
  '/volatilite': '/charts/volatility',
  // Simulation et Models réunies dans la rubrique Plan
  '/simulation': '/plan/projection',
  '/simulation/scenarios': '/plan/projection/scenarios',
  '/simulation/bootstrap': '/plan/projection/bootstrap',
  '/simulation/regimes': '/plan/projection/regimes',
  '/simulation/macro-factors': '/plan/projection/macro-factors',
  '/simulation/macro': '/plan/projection/macro-factors',
  '/simulation/stress-testing': '/plan/risk',
  '/simulation/stress': '/plan/risk',
  '/simulation/backtesting': '/plan/risk/backtesting',
  '/simulation/backtest': '/plan/risk/backtesting',
  '/simulation/parametric': '/plan/risk/parametric',
  '/simulation/parametrique': '/plan/risk/parametric',
  '/models': '/plan/your-plan',
  '/models/target': '/plan/your-plan',
  '/models/classic': '/explore/classic',
  // Page Allocation supprimée : ta cible et sa comparaison sont sur Your plan
  '/plan/allocation': '/plan/your-plan',
  // Classic déplacé de Plan > Allocation vers Explore
  '/plan/allocation/classic': '/explore/classic',
  '/plan/projection/compound': '/plan/your-plan', // méthode Compound retirée : la même projection, année par année, est dans Your plan
  '/models/fire': '/plan/fire',
  '/models/estate': '/plan/estate',
  '/models/diversifier': '/plan/risk/parametric', // menu Diversifier retiré : sa frontière est sur la page Parametric
  '/modeles': '/explore/classic', // ancienne adresse des portefeuilles modèles (Classic)
  '/modeles/target': '/plan/your-plan',
  // Variation mensuelle retirée de Flow : la performance par mois, versements mis à part, est sur Performance
  '/charts/monthly-change': '/charts/performance',
  // Pages du propriétaire réunies sous le menu Visibility
  '/owner/charts': '/visibility/charts',
  '/owner/simulation': '/visibility/plan',
  '/owner/models': '/visibility/plan',
  '/owner/resources': '/visibility/resources',
  '/visibility/simulation': '/visibility/plan',
  '/visibility/models': '/visibility/plan',
}

/** Page d'un graphique : /graphiques/<ancien> -> /charts/<nouveau>. */
export const LEGACY_CHART_SLUGS = {
  'flux-budget': 'budget',
  'repartition-mensuelle': 'monthly-allocation',
  'evolution-par-actif': 'assets-over-time',
  'patrimoine-devises': 'wealth-by-currency',
  'dettes-par-actif': 'debts-by-asset',
  'variation-mensuelle': 'monthly-change', // graphique retiré de Flow : /charts/monthly-change mène à Performance
  'entrees-sorties': 'inflows-outflows',
  'patrimoine-tendance': 'wealth-trend',
  'performance-sous-types': 'sub-asset-performance',
  'enveloppes-instruments': 'envelope-instruments',
  'enveloppes-evolution': 'envelope-history',
  'enveloppes-types': 'envelope-asset-types',
  'enveloppes-zones': 'envelope-areas',
  'volatilite-1-an': 'volatility-1-year',
}

/** Graphiques de Volatility, une adresse par période : volatilite-6-mois, volatilite-1-an, volatilite-2-ans. */
export const LEGACY_VOLATILITY = [
  { from: /^volatilite-(\d+)-mois$/, to: 'volatility-$1-months' },
  { from: /^volatilite-(\d+)-ans?$/, to: 'volatility-$1-years' },
]

/** Nouvelle adresse (sous /charts/) d'une page de graphique de l'ancienne rubrique /graphiques/. */
export function legacyChartSlug(slug) {
  if (LEGACY_CHART_SLUGS[slug]) return LEGACY_CHART_SLUGS[slug]
  const rule = LEGACY_VOLATILITY.find(({ from }) => from.test(slug))
  return rule ? slug.replace(rule.from, rule.to) : slug // inconnu : la nouvelle rubrique dira qu'il n'existe pas
}
