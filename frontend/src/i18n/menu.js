// Noms des menus : toujours en anglais, quelle que soit la langue du site (choix du projet).
// Ils ne sont donc pas dans fr.json / en.json / th.json. Tout le reste de l'interface est traduit,
// y compris les titres des pages et les phrases qui renvoient à ces menus (qui reprennent ces noms tels quels).

export const MENU_NAMES = {
  // En-tête et pied de page
  sheet: 'GoogleSheet',
  charts: 'Charts',
  simulation: 'Simulation',
  models: 'Models',
  // Menu de la rubrique GoogleSheet (SheetLayout.vue), dans l'ordre du menu
  connection: 'Connection',
  monthlyCopy: 'Monthly copy',
  demo: 'Demo',
  tutorial: 'Tutorial',
  // Menu de la rubrique Simulation (SimulationLayout.vue, lib/simulationMenu.js)
  monteCarlo: 'Monte Carlo',
  backtest: 'Backtesting',
  stress: 'Stress testing',
  scenarios: 'Scenarios',
  parametric: 'Parametric',
  bootstrap: 'Bootstrap',
  regimes: 'Regimes',
  macro: 'Macro factors',
  advanced: 'Advanced', // titre des méthodes avancées du menu de Simulation (lib/simulationMenu.js)
  // Menu de la rubrique Models (ModelsLayout.vue)
  target: 'Target',
  fire: 'FIRE',
  estate: 'Estate',
  classic: 'Classic',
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
  envelopes: 'Envelopes',
  strategy: 'Strategy',
  volatility: 'Volatility',
  budget: 'Budget',
  // Menu du compte, propriétaire seulement (AccountMenu.vue, page /owner)
  owner: 'Admin',
  // Rubrique /visibility (VisibilityLayout.vue) : ce que le site affiche ou masque pour tous ; son menu reprend les noms
  // des rubriques (Charts, Simulation, Models, Resources)
  visibility: 'Visibility',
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
