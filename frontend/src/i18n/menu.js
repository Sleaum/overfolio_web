// Noms des menus : toujours en anglais, quelle que soit la langue du site (choix du projet).
// Ils ne sont donc pas dans fr.json / en.json / th.json. Tout le reste de l'interface est traduit,
// y compris les titres des pages et les phrases qui renvoient à ces menus (qui reprennent ces noms tels quels).

export const MENU_NAMES = {
  // En-tête et pied de page
  sheet: 'Sheet',
  // Entrée de l'en-tête qui réunit Macro et Resources (lib/explore.js)
  explore: 'Explore',
  charts: 'Charts',
  plan: 'Plan',
  // Page de saisie de la rubrique Plan, en tête de son menu
  yourPlan: 'Your plan',
  // Menu de la rubrique GoogleSheet (SheetLayout.vue), dans l'ordre du menu
  connection: 'Connection',
  monthlyCopy: 'Monthly copy',
  demo: 'Demo',
  tutorial: 'Tutorial',
  // Rubrique Plan (PlanLayout.vue, lib/planMenu.js) : ses cinq pages, puis les méthodes de chacune (onglets)
  allocation: 'Allocation',
  projection: 'Projection',
  risk: 'Risk',
  fire: 'FIRE',
  estate: 'Estate',
  target: 'Target',
  monteCarlo: 'Monte Carlo',
  backtest: 'Backtesting',
  stress: 'Stress testing',
  scenarios: 'Scenarios',
  parametric: 'Parametric',
  bootstrap: 'Bootstrap',
  regimes: 'Regimes',
  macro: 'Macro factors',
  // Rubrique Macro (MacroLayout.vue) : son nom, puis ses entrées (préfixe mac_ : « macro » est déjà Macro factors)
  macroSection: 'Macro',
  mac_overview: 'Overview',
  mac_rates: 'Rates',
  mac_inflation: 'Inflation',
  mac_labor: 'Labor',
  mac_leading: 'Leading',
  mac_markets: 'Markets',
  mac_megatrends: 'Megatrends',
  mac_calendar: 'Calendar',
  // Menu de la rubrique Charts (GraphiquesLayout.vue, lib/charts/index.js)
  flow: 'Flow',
  snapshot: 'Snapshot',
  performance: 'Performance',
  annualReview: 'Annual review',
  monthReview: 'Month review',
  taxes: 'Taxes',
  envelopes: 'Envelopes',
  strategy: 'Strategy',
  volatility: 'Volatility',
  budget: 'Budget',
  // Menu du compte, propriétaire seulement (AccountMenu.vue, page /owner)
  owner: 'Admin',
  // Rubrique /visibility (VisibilityLayout.vue) : ce que le site affiche ou masque pour tous ; son menu reprend les noms
  // des rubriques (Charts, Plan, Macro, Resources)
  visibility: 'Visibility',
  // Onglets d'Explore > Allocation (ExploreLayout.vue, lib/explore.js)
  classic: 'Classic',
  legends: 'Legends',
  compare: 'Compare',
  // Rubrique Resources (ResourcesLayout.vue, lib/resources.js) : une entrée par actif
  resources: 'Resources',
  res_general: 'General',
  res_stocks: 'Stocks',
  res_etfs: 'ETFs & funds',
  res_bonds: 'Bonds',
  res_cash: 'Cash & savings',
  res_realEstate: 'Real estate',
  res_bitcoin: 'Bitcoin',
  res_crypto: 'Crypto',
  res_commodities: 'Commodities',
  res_privateEquity: 'Private equity',
  res_alternatives: 'Alternatives',
  res_derivatives: 'Derivatives',
  res_taxes: 'Taxes & envelopes',
}
