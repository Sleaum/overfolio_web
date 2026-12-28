// Préférences de la personne, gardées par le navigateur (localStorage) : un seul endroit pour toutes.
// Quand les comptes existeront (page /newpage), ce module sera le seul à changer pour les ranger sur le compte.
//
// Pas d'import dans ce fichier : il est lu aussi par Node (vite.config.ts, pour le script de index.html).

/** Appelées à chaque préférence gardée : un calcul qui en lit une (ProjectionCompare.vue) la relit. */
export const writeListeners = new Set()

/** Nom de chaque préférence → clé dans le navigateur. */
export const PREFERENCES = {
  theme: 'overfolio-theme', // 'light' | 'dark' ; absente = suivre le système
  locale: 'overfolio-locale', // code de langue (lib/language.js ; profil aussi pour un compte connecté) ; absente = langue du navigateur
  simulation: 'overfolio.simulation.v1', // réglages avancés de Monte Carlo : frais, prêt, hypothèses par type d'actif… (JSON ; le plan partagé est sur le compte, lib/goal.js)
  planUnit: 'overfolio-plan-unit', // 'nominal' : projections en monnaie courante (lib/plan.js) ; absente = monnaie d'aujourd'hui
  backtest: 'overfolio.backtest.v1', // choix de la page Risk > Backtesting : période, courbe (JSON)
  scenarios: 'overfolio.scenarios.v1', // choix de la page Projection > Scenarios : rendements saisis (JSON)
  parametric: 'overfolio.parametric.v1', // choix de la page Risk > Parametric : données utilisées (JSON)
  diversifier: 'overfolio.diversifier.v1', // frontière avec un actif diversifiant (Parametric) : période, actif ajouté, levier, spread (JSON)
  bootstrap: 'overfolio.bootstrap.v1', // choix de la page Projection > Bootstrap : taille des blocs (JSON)
  macro: 'overfolio.macro.v1', // choix de la page Projection > Macro factors : variable affichée (JSON)
  snapshotRing: 'overfolio-snapshot-ring', // anneau de Snapshot > Ton patrimoine : 'asset' (par type, défaut) | 'sub' (par sous-type)
  macroBoard: 'overfolio-macro-span', // période des graphiques de la rubrique Macro : '5y' | '10y' | 'all' (lib/macroBoard.js) ; absente = 10 ans
  stress: 'overfolio.stress.v1', // choix de la page Risk > Stress testing : crise détaillée, choc sur mesure (JSON)
  amounts: 'overfolio-amounts', // 'gross' | 'net' : bouton Brut / Net de Charts (lib/amounts.js)
  currency: 'overfolio-currency', // devise d'affichage de Charts et Plan (lib/displayCurrency.js) ; absente = euro
  volatility: 'overfolio-volatility', // périodes de Volatility en mois, « 1,3,6 » (lib/volatilityWindows.js) ; absente = 1,3,12
  performance: 'overfolio-performance', // périodes de Snapshot en jours, « 30,90 » (lib/performanceWindows.js) ; absente = 30,90,365
  privacy: 'overfolio-privacy', // 'on' : montants masqués (bouton Privacy de l'en-tête, lib/privacy.js) ; absente = visibles
  benchmarks: 'overfolio-benchmarks', // ETF de comparaison de la page Performance, « msciWorld,sp500 » (lib/benchmarks.js) ; absente = MSCI World
  alertsSeen: 'overfolio-alerts-seen', // alertes de tes positions marquées « Vu » (Month review) : { id: { month, size } } (JSON, lib/alertsSeen.js) ; absente = aucune
  usageMenu: 'overfolio-usage-menu', // 'open' : « Financier ou usage » ouvert sous le menu de Charts, sur grand écran (components/UsageMenuSettings.vue) ; absente = replié
  planSummary: 'overfolio-plan-summary', // 'closed' : synthèse « Ton plan » repliée sous le menu de Plan (components/plan/PlanSummary.vue) ; absente = ouverte
  sideFigures: 'overfolio-side-figures', // 'closed' : « Chiffres » replié sous le menu de Charts (components/SideFigures.vue) ; absente = ouvert
  sheetSteps: 'overfolio-sheet-steps', // 'closed' : « Ta feuille vers Overfolio » replié sous le menu de GoogleSheet (components/ConnectionSteps.vue) ; absente = ouvert sur grand écran
  performanceScope: 'overfolio-performance-scope', // patrimoine suivi par la page Performance : 'financial' | 'usage' (lib/returns.js SCOPES) ; absente = tout
  triangleScope: 'overfolio-triangle-scope', // triangle de Snapshot : 'all' | 'usage' (components/TriangleCard.vue) ; absente = financier
  riskFree: 'overfolio-risk-free', // taux sans risque de la page Performance, en % par an (« 2.5 ») ; absente = 0
  currencyAxis: 'overfolio-currency-axis', // 'min' : axe de Patrimoine par devise depuis le minimum (lib/currencyAxis.js) ; absente = depuis 0
  inoutScope: 'overfolio-inout-scope', // lignes de « Entrées, sorties et impôts » de Flow : 'financial' | 'usage' (lib/inoutScope.js) ; absente = toutes
  assetLines: 'overfolio-asset-lines', // courbes choisies dans « Évolution par type d'actif » de Flow : liste de types et de sous-types (JSON, lib/assetLines.js) ; absente = tous les types
  trendMode: 'overfolio-trend-mode', // 'regression' : écart à la droite de régression, en σ, dans Volatility (lib/trendMode.js) ; absente = écart à la moyenne
  demo: 'overfolio-demo', // profil de la feuille de démo affiché dans Charts (lib/demo.js) ; absente = ta feuille
  // Ancien emplacement des couleurs des types d'actifs : elles sont désormais sur le profil, en base.
  // Lu une fois pour les recopier sur le profil, puis effacé (assetColorsSetting de lib/palette.js).
  assetColors: 'overfolio-asset-colors',
}

/** Valeur enregistrée, ou null (absente, ou stockage indisponible en navigation privée). */
export function readPreference(name) {
  try {
    return localStorage.getItem(PREFERENCES[name])
  } catch {
    return null
  }
}

/** Enregistre une valeur ; null l'efface. Sans stockage, le choix vaut pour cette visite. */
export function writePreference(name, value) {
  for (const listener of writeListeners) listener()
  try {
    if (value === null || value === undefined) localStorage.removeItem(PREFERENCES[name])
    else localStorage.setItem(PREFERENCES[name], value)
  } catch {
    // Stockage indisponible : rien à faire
  }
}
