import { createRouter, createWebHistory, type RouteLocationNormalized, type RouteRecordRaw } from 'vue-router'
import { onLocaleChange, t } from '../i18n/index.js'
// La page d'accueil est chargée tout de suite ; les autres pages sont chargées à la demande (bundle d'entrée plus léger,
// et ECharts n'est téléchargé que lorsqu'on ouvre une page de graphiques).
import HeroSection from '../views/HeroSection.vue'
import { UPCOMING_METHODS } from '../lib/simulationMenu.js'
import { RESOURCE_ASSETS } from '../lib/resources.js'
import { LEGACY_PAGES, legacyChartSlug } from './legacyPaths.js'
import { session, sessionReady } from '../lib/auth.js'
import { SUBSCRIPTION_PATH, VISIBILITY_PATH, guardTarget, isPublicPath } from '../lib/access.js'
import { demoLockedSection, demoProfile } from '../lib/demo.js'

// Adresses : le nom anglais du menu, en minuscules, sous sa rubrique (convention et anciennes adresses : legacyPaths.js)

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'Home', component: HeroSection, meta: { titleKey: 'pages.home' } },
  { path: '/newpage', name: 'NewPage', component: () => import('../views/NewPage.vue'), meta: { titleKey: 'pages.login' } },
  {
    path: SUBSCRIPTION_PATH,
    name: 'Subscription',
    component: () => import('../views/SubscriptionPage.vue'),
    meta: { titleKey: 'pages.subscription' },
  },
  {
    // Rubrique Resources : menu des actifs à gauche (ResourcesLayout.vue, lib/resources.js) ; /resources ouvre General
    path: '/resources',
    component: () => import('../views/ResourcesLayout.vue'),
    children: RESOURCE_ASSETS.map((item) => ({
      path: item.slug,
      name: `Resources-${item.key}`,
      component: () => import('../views/ResourcesPage.vue'),
      meta: { titleKey: `resources.assets.${item.key}.title`, asset: item.key },
    })),
  },
  // Page Admin : propriétaire du site seulement (garde du routeur, lib/access.js ; le serveur refuse les autres)
  { path: '/owner', name: 'Owner', component: () => import('../views/OwnerPage.vue'), meta: { titleKey: 'pages.owner' } },
  {
    // Rubrique Visibility (propriétaire seulement) : menu à gauche, ce que le site affiche ou masque pour tous
    // (lib/hiddenCharts.js) : graphiques de Charts, de Simulation, de Models et de Macro, rubriques de Resources. /visibility ouvre Charts.
    path: VISIBILITY_PATH,
    component: () => import('../views/VisibilityLayout.vue'),
    children: [
      { path: '', redirect: `${VISIBILITY_PATH}/charts` },
      { path: 'charts', name: 'Visibility-charts', component: () => import('../views/OwnerChartsPage.vue'), meta: { titleKey: 'pages.ownerCharts' } },
      ...(['simulation', 'models', 'macro', 'resources'] as const).map((kind) => ({
        path: kind,
        name: `Visibility-${kind}`,
        component: () => import('../views/OwnerVisibilityPage.vue'),
        meta: { titleKey: `pages.owner${kind[0].toUpperCase()}${kind.slice(1)}`, visibility: kind },
      })),
    ],
  },
  {
    // Rubrique GoogleSheet : menu à gauche (SheetLayout.vue : Connection, Monthly copy, Demo, Tutorial), Connection (/googlesheet, brancher la feuille et
    // Tout actualiser), Tutorial (/googlesheet/tutorial, comment créer et remplir la feuille) et Demo
    // (/googlesheet/demo, choisir une feuille de démo et voir Charts avec elle : lib/demo.js), Monthly copy
    // (/googlesheet/monthly-copy, recopier portfolio à la suite de history dans la feuille Google)
    path: '/googlesheet',
    component: () => import('../views/SheetLayout.vue'),
    children: [
      { path: '', name: 'SheetPage', component: () => import('../views/SourcePage.vue'), meta: { titleKey: 'pages.sheet' } },
      { path: 'tutorial', name: 'SheetTutorial', component: () => import('../views/SheetTutorialPage.vue'), meta: { titleKey: 'pages.sheetTutorial' } },
      { path: 'monthly-copy', name: 'SheetMonthlyCopy', component: () => import('../views/SheetMonthlyCopyPage.vue'), meta: { titleKey: 'pages.sheetMonthlyCopy' } },
      { path: 'demo', name: 'SheetDemo', component: () => import('../views/SheetDemoPage.vue'), meta: { titleKey: 'pages.sheetDemo' } },
    ],
  },
  {
    // Rubrique Charts : menu à gauche, page choisie à droite (GraphiquesLayout.vue) ; /charts ouvre Snapshot, le bilan
    // du jour (ton patrimoine, sa variation, d'où elle vient, l'écart à ta cible).
    // Pages qui réunissent plusieurs graphiques, puis la page d'un graphique seul (/charts/<slug>).
    path: '/charts',
    component: () => import('../views/GraphiquesLayout.vue'),
    children: [
      { path: '', name: 'EchartPage', redirect: '/charts/snapshot' },
      { path: 'flow', name: 'PortfolioFlow', component: () => import('../views/PortfolioFlowPage.vue'), meta: { titleKey: 'pages.flow' } },
      { path: 'snapshot', name: 'PortfolioSnapshot', component: () => import('../views/SnapshotPage.vue'), meta: { titleKey: 'pages.snapshot' } },
      { path: 'performance', name: 'Performance', component: () => import('../views/PerformancePage.vue'), meta: { titleKey: 'pages.performance' } },
      { path: 'annual-review', name: 'AnnualReview', component: () => import('../views/AnnualReviewPage.vue'), meta: { titleKey: 'pages.annualReview' } },
      { path: 'strategy', name: 'Strategy', component: () => import('../views/StrategyPage.vue'), meta: { titleKey: 'pages.strategy' } },
      { path: 'envelopes', name: 'Envelopes', component: () => import('../views/EnvelopesPage.vue'), meta: { titleKey: 'pages.envelopes' } },
      { path: 'volatility', name: 'Volatility', component: () => import('../views/VolatilityPage.vue'), meta: { titleKey: 'pages.volatility' } },
      // Pas de meta.titleKey : la page du graphique donne elle-même son titre
      { path: ':slug', name: 'ChartPage', component: () => import('../views/GraphiquePage.vue') },
    ],
  },
  {
    // Rubrique Simulation : menu des méthodes à gauche (SimulationLayout.vue, lib/simulationMenu.js) ; /simulation ouvre
    // Monte Carlo, /simulation/backtesting le Backtesting, /simulation/stress-testing le Stress testing, /simulation/scenarios
    // les Scenarios, /simulation/parametric les modèles paramétriques,
    // /simulation/bootstrap le Bootstrap, /simulation/regimes les modèles à régimes,
    // /simulation/macro-factors les facteurs macroéconomiques. Les méthodes encore en préparation ont une page de présentation (SimulationMethodPage.vue).
    path: '/simulation',
    component: () => import('../views/SimulationLayout.vue'),
    children: [
      { path: '', name: 'Simulation', component: () => import('../views/SimulationMonteCarloPage.vue'), meta: { titleKey: 'pages.monteCarlo' } },
      {
        path: 'backtesting',
        name: 'Simulation-backtest',
        component: () => import('../views/SimulationBacktestPage.vue'),
        meta: { titleKey: 'simMethods.backtest.title' },
      },
      {
        path: 'stress-testing',
        name: 'Simulation-stress',
        component: () => import('../views/SimulationStressPage.vue'),
        meta: { titleKey: 'simMethods.stress.title' },
      },
      {
        path: 'scenarios',
        name: 'Simulation-scenarios',
        component: () => import('../views/SimulationScenariosPage.vue'),
        meta: { titleKey: 'simMethods.scenarios.title' },
      },
      {
        path: 'parametric',
        name: 'Simulation-parametric',
        component: () => import('../views/SimulationParametricPage.vue'),
        meta: { titleKey: 'simMethods.parametric.title' },
      },
      {
        path: 'bootstrap',
        name: 'Simulation-bootstrap',
        component: () => import('../views/SimulationBootstrapPage.vue'),
        meta: { titleKey: 'simMethods.bootstrap.title' },
      },
      {
        path: 'regimes',
        name: 'Simulation-regimes',
        component: () => import('../views/SimulationRegimesPage.vue'),
        meta: { titleKey: 'simMethods.regimes.title' },
      },
      {
        path: 'macro-factors',
        name: 'Simulation-macro',
        component: () => import('../views/SimulationMacroPage.vue'),
        meta: { titleKey: 'simMethods.macro.title' },
      },
      ...UPCOMING_METHODS.map((item) => ({
        path: item.to.replace('/simulation/', ''),
        name: `Simulation-${item.key}`,
        component: () => import('../views/SimulationMethodPage.vue'),
        meta: { titleKey: `simMethods.${item.key}.title`, method: item.key },
      })),
    ],
  },
  {
    // Rubrique Macro : menu à gauche (MacroLayout.vue), indicateurs macroéconomiques publics zone par zone : Overview
    // (/macro/overview, la conjoncture en un coup d'œil ; /macro y mène), Rates (/macro/rates, taux directeurs, taux de
    // marché, pente de la courbe), Inflation (/macro/inflation), Labor (/macro/labor), Leading (/macro/leading), Markets (/macro/markets),
    // Megatrends (/macro/megatrends), Calendar (/macro/calendar)
    path: '/macro',
    component: () => import('../views/MacroLayout.vue'),
    children: [
      { path: '', name: 'Macro', redirect: '/macro/overview' },
      { path: 'overview', name: 'MacroOverview', component: () => import('../views/MacroOverviewPage.vue'), meta: { titleKey: 'pages.macroOverview' } },
      { path: 'rates', name: 'MacroRates', component: () => import('../views/MacroRatesPage.vue'), meta: { titleKey: 'pages.macroRates' } },
      { path: 'inflation', name: 'MacroInflation', component: () => import('../views/MacroInflationPage.vue'), meta: { titleKey: 'pages.macroInflation' } },
      { path: 'labor', name: 'MacroLabor', component: () => import('../views/MacroLaborPage.vue'), meta: { titleKey: 'pages.macroLabor' } },
      { path: 'leading', name: 'MacroLeading', component: () => import('../views/MacroLeadingPage.vue'), meta: { titleKey: 'pages.macroLeading' } },
      { path: 'markets', name: 'MacroMarkets', component: () => import('../views/MacroMarketsPage.vue'), meta: { titleKey: 'pages.macroMarkets' } },
      { path: 'megatrends', name: 'MacroMegatrends', component: () => import('../views/MacroMegatrendsPage.vue'), meta: { titleKey: 'pages.macroMegatrends' } },
      { path: 'calendar', name: 'MacroCalendar', component: () => import('../views/MacroCalendarPage.vue'), meta: { titleKey: 'pages.macroCalendar' } },
    ],
  },
  {
    // Rubrique Models : menu à gauche (ModelsLayout.vue), Target (/models/target, ta répartition cible et le plan pour
    // l'atteindre ; /models y mène), FIRE (/models/fire, ton indépendance financière), Estate (/models/estate, la
    // transmission de ton patrimoine) et Classic (/models/classic, les portefeuilles modèles)
    path: '/models',
    component: () => import('../views/ModelsLayout.vue'),
    children: [
      { path: '', name: 'Models', redirect: '/models/target' },
      { path: 'target', name: 'ModelsTarget', component: () => import('../views/ModelsTargetPage.vue'), meta: { titleKey: 'pages.modelsTarget' } },
      { path: 'fire', name: 'ModelsFire', component: () => import('../views/ModelsFirePage.vue'), meta: { titleKey: 'pages.modelsFire' } },
      { path: 'estate', name: 'ModelsEstate', component: () => import('../views/ModelsEstatePage.vue'), meta: { titleKey: 'pages.modelsEstate' } },
      { path: 'classic', name: 'ModelsClassic', component: () => import('../views/ModelsClassicPage.vue'), meta: { titleKey: 'pages.models' } },
    ],
  },
  // Anciennes adresses : la même page à sa nouvelle adresse, avec sa requête et son ancre
  ...Object.entries(LEGACY_PAGES).map(([from, to]): RouteRecordRaw => ({
    path: from,
    redirect: (route) => ({ path: to, query: route.query, hash: route.hash }),
  })),
  {
    path: '/graphiques/:slug',
    redirect: (route) => ({ path: `/charts/${legacyChartSlug(String(route.params.slug))}`, query: route.query, hash: route.hash }),
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('../views/NotFoundPage.vue'),
    meta: { titleKey: 'pages.notFound' },
  },
]

/**
 * Élément visé par une ancre (#section), attendu jusqu'à `timeout` ms : une page qui charge ses données (Snapshot,
 * Flow…) ne l'affiche qu'une fois la table reçue. null s'il ne vient pas, ou si l'ancre n'est pas un sélecteur valable.
 */
function waitForElement(selector: string, timeout = 4000): Promise<Element | null> {
  const started = Date.now()
  return new Promise((resolve) => {
    const look = () => {
      let element: Element | null = null
      try {
        element = document.querySelector(selector)
      } catch {
        resolve(null)
        return
      }
      if (element || Date.now() - started > timeout) resolve(element)
      else window.setTimeout(look, 100)
    }
    look()
  })
}

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition // retour arrière : on retrouve sa place

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Ancre (#section) : on s'arrête sous l'en-tête fixe de 64 px, une fois la section affichée (lien d'une autre page
    // vers /charts/snapshot#patrimoine-usage, le choix sous le menu de Charts : il attend portfolio) ; sans elle, haut de la page
    if (to.hash) {
      const behavior = reduceMotion ? 'auto' : 'smooth'
      return waitForElement(to.hash).then((element) => (element ? { el: element, top: 88, behavior } : to.path === from.path ? false : { top: 0 }))
    }

    // Même page, seule la requête change (/googlesheet?onglet=…) : on ne remonte pas
    if (to.path === from.path) return false

    return { top: 0 }
  },
})

// Titre de l'onglet : meta.titleKey (clé de i18n/*.json), traduit dans la langue active et refait quand elle change
// Pages selon le niveau d'accès (lib/access.js) : présentation, connexion et Resources pour tous ; GoogleSheet et abonnement
// pour tout compte connecté, comme Charts en mode démo ; le reste avec un accès complet. Sinon : connexion (sans
// session) ou abonnement (membre), qui ramènent ensuite sur la page demandée (?next=). Le serveur refuse de toute
// façon l'API (401, 402). Pendant la démo, Resources, bien que publique, attend la session : fermée à un compte connecté.
router.beforeEach(async (to) => {
  if (isPublicPath(to.path) && !(demoProfile.value && demoLockedSection(to.path))) return true
  await sessionReady()
  return guardTarget(to, session, demoProfile.value)
})

function setTitle(route: RouteLocationNormalized) {
  const key = route.meta.titleKey
  if (typeof key === 'string') document.title = `${t(key)} | Overfolio`
}
router.afterEach(setTitle)
onLocaleChange(() => setTitle(router.currentRoute.value))

export default router
