// Menu de la rubrique Simulation (SimulationLayout.vue) : une entrée par méthode, dans l'ordre d'affichage.
// L'essentiel d'abord (Monte Carlo, Scenarios, Stress testing, Backtesting), puis les méthodes avancées, sous le titre
// « Advanced » (`section` : titre posé avant l'entrée, components/SectionLayout.vue).
// `ready` : la page est faite ; sinon l'entrée porte la mention « bientôt » et ouvre la présentation de la méthode
// (SimulationMethodPage.vue). Noms toujours en anglais (i18n/menu.js) ; textes des méthodes : rubrique simMethods.

import { MENU_NAMES } from '../i18n/menu.js'

export const SIMULATION_MENU = [
  // L'essentiel : atteindre ton objectif, quelques scénarios, résister à une crise, ce qu'aurait donné le passé
  { key: 'monteCarlo', to: '/simulation', ready: true, group: 'main' },
  { key: 'scenarios', to: '/simulation/scenarios', ready: true, group: 'main' },
  { key: 'stress', to: '/simulation/stress-testing', ready: true, group: 'main' },
  { key: 'backtest', to: '/simulation/backtesting', ready: true, group: 'main' },
  // Méthodes avancées
  { key: 'parametric', to: '/simulation/parametric', ready: true, group: 'advanced' },
  { key: 'bootstrap', to: '/simulation/bootstrap', ready: true, group: 'advanced' },
  { key: 'regimes', to: '/simulation/regimes', ready: true, group: 'advanced' },
  { key: 'macro', to: '/simulation/macro-factors', ready: true, group: 'advanced' },
].map((item, i, all) => ({
  ...item,
  title: MENU_NAMES[item.key],
  // Titre du groupe, posé avant sa première entrée
  section: item.group === 'advanced' && all[i - 1]?.group !== 'advanced' ? MENU_NAMES.advanced : '',
}))

/** Méthodes encore en préparation : une route de présentation chacune. */
export const UPCOMING_METHODS = SIMULATION_MENU.filter((item) => !item.ready)
