// Rubrique Plan (views/PlanLayout.vue) : cinq pages, une question chacune. Trois d'entre elles y répondent par plusieurs
// méthodes, choisies par des onglets (components/plan/MethodTabs.vue) ; la première s'ouvre à l'adresse de la page.
// Seule source du menu, des onglets, des routes (router/index.ts), du PDF du site (lib/pdfExport.js) et de Visibility
// (lib/chartCatalog.js). Noms toujours en anglais (i18n/menu.js) ; questions et phrases : rubrique planPages.
//
// - `titleKey` : titre de la page dans l'onglet du navigateur ;
// - `units` : la page projette des montants, le bandeau « Ton plan » propose la monnaie d'aujourd'hui ou courante ;
// - `trials: false` : pas d'essai sur cette page (Estate ne dépend pas du plan).
// Ajouter une méthode : une ligne ici, sa vue dans router/index.ts, ses graphiques dans lib/chartCatalog.js.

import { MENU_NAMES } from '../i18n/menu.js'

export const PLAN_PATH = '/plan'

/** @type {{ key: string, trials?: boolean, methods: { key: string, slug?: string, titleKey: string, units?: boolean }[] }[]} */
const PAGES = [
  {
    key: 'allocation',
    methods: [
      { key: 'target', titleKey: 'pages.target', units: true },
      { key: 'classic', slug: 'classic', titleKey: 'pages.models' },
    ],
  },
  {
    key: 'projection',
    methods: [
      { key: 'monteCarlo', titleKey: 'pages.monteCarlo', units: true },
      { key: 'compound', slug: 'compound', titleKey: 'planPages.compound.title', units: true },
      { key: 'scenarios', slug: 'scenarios', titleKey: 'simMethods.scenarios.title', units: true },
      { key: 'bootstrap', slug: 'bootstrap', titleKey: 'simMethods.bootstrap.title', units: true },
      { key: 'regimes', slug: 'regimes', titleKey: 'simMethods.regimes.title', units: true },
      { key: 'macro', slug: 'macro-factors', titleKey: 'simMethods.macro.title', units: true },
    ],
  },
  {
    key: 'risk',
    methods: [
      { key: 'stress', titleKey: 'simMethods.stress.title' },
      { key: 'backtest', slug: 'backtesting', titleKey: 'simMethods.backtest.title' },
      { key: 'parametric', slug: 'parametric', titleKey: 'simMethods.parametric.title' },
    ],
  },
  { key: 'fire', methods: [{ key: 'fire', titleKey: 'pages.fire' }] },
  { key: 'estate', trials: false, methods: [{ key: 'estate', titleKey: 'pages.estate' }] },
]

/** Les cinq pages : [{ key, to, title, trials, methods: [{ key, to, title, titleKey, units }] }], dans l'ordre du menu. */
export const PLAN_PAGES = PAGES.map((page) => {
  const to = `${PLAN_PATH}/${page.key}`
  return {
    key: page.key,
    to,
    title: MENU_NAMES[page.key],
    trials: page.trials !== false,
    methods: page.methods.map(({ key, slug, titleKey, units = false }) => ({
      key,
      to: slug ? `${to}/${slug}` : to,
      title: MENU_NAMES[key],
      titleKey,
      units,
    })),
  }
})

/** Toutes les méthodes, avec leur page : [{ page, key, to, … }]. */
export const PLAN_METHODS = PLAN_PAGES.flatMap((page) => page.methods.map((method) => ({ ...method, page })))
