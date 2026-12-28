// Rubrique Plan (views/PlanLayout.vue) : quatre pages, une question chacune, après « Your plan » (la saisie, hors de cette liste). Deux d'entre elles y répondent par plusieurs
// méthodes, choisies par des onglets (components/plan/MethodTabs.vue) ; la première s'ouvre à l'adresse de la page.
// Seule source du menu, des onglets, des routes (router/index.ts), du PDF du site (lib/pdfExport.js) et de Visibility
// (lib/chartCatalog.js). Noms toujours en anglais (i18n/menu.js) ; questions et phrases : rubrique planPages.
//
// - `titleKey` : titre de la page dans l'onglet du navigateur ;
// - `units` : la page projette des montants, le bouton en haut du menu propose la valeur d'aujourd'hui ou courante ;
// - `guide` : page de texte seule (FIRE : explication ; Estate : à venir), sans synthèse du plan ni page au PDF ;
// - `beta` : page encore en bêta, pastille dans le menu de gauche.
// Ajouter une méthode : une ligne ici, sa vue dans router/index.ts, ses graphiques dans lib/chartCatalog.js.

import { MENU_NAMES } from '../i18n/menu.js'

export const PLAN_PATH = '/plan'

/** @type {{ key: string, guide?: boolean, beta?: boolean, methods: { key: string, slug?: string, titleKey: string, units?: boolean }[] }[]} */
const PAGES = [
  {
    key: 'projection',
    beta: true,
    methods: [
      { key: 'monteCarlo', titleKey: 'pages.monteCarlo', units: true },
      { key: 'scenarios', slug: 'scenarios', titleKey: 'simMethods.scenarios.title', units: true },
      { key: 'bootstrap', slug: 'bootstrap', titleKey: 'simMethods.bootstrap.title', units: true },
      { key: 'regimes', slug: 'regimes', titleKey: 'simMethods.regimes.title', units: true },
      { key: 'macro', slug: 'macro-factors', titleKey: 'simMethods.macro.title', units: true },
    ],
  },
  {
    key: 'risk',
    beta: true,
    methods: [
      { key: 'stress', titleKey: 'simMethods.stress.title' },
      { key: 'backtest', slug: 'backtesting', titleKey: 'simMethods.backtest.title' },
      { key: 'parametric', slug: 'parametric', titleKey: 'simMethods.parametric.title' },
    ],
  },
  { key: 'fire', guide: true, beta: true, methods: [{ key: 'fire', titleKey: 'pages.fire' }] },
  { key: 'estate', guide: true, beta: true, methods: [{ key: 'estate', titleKey: 'pages.estate' }] },
]

/** Les quatre pages : [{ key, to, title, guide, beta, methods: [{ key, to, title, titleKey, units }] }], dans l'ordre du menu. */
export const PLAN_PAGES = PAGES.map((page) => {
  const to = `${PLAN_PATH}/${page.key}`
  return {
    key: page.key,
    to,
    title: MENU_NAMES[page.key],
    guide: page.guide === true,
    beta: page.beta === true,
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
