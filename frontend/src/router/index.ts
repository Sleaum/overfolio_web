import { createRouter, createWebHistory, type RouteLocationNormalized, type RouteRecordRaw } from 'vue-router'
import { onLocaleChange, t } from '../i18n/index.js'
// La page d'accueil est chargée tout de suite ; les autres pages sont chargées à la demande (bundle d'entrée plus léger,
// et ECharts n'est téléchargé que lorsqu'on ouvre une page de graphiques).
import HeroSection from '../views/HeroSection.vue'
import { PLAN_METHODS, PLAN_PATH } from '../lib/planMenu.js'
import { PLAN_INPUTS_PATH } from '../lib/planForm.js'
import { CLASSIC_PATH, COMPARE_PATH, LEGENDS_PATH } from '../lib/explore.js'
import { LEGAL_PATHS } from '../lib/legalPages.js'
import { RESOURCE_ASSETS } from '../lib/resources.js'
import { LEGACY_PAGES, legacyChartSlug } from './legacyPaths.js'
import { session, sessionReady } from '../lib/auth.js'
import { SUBSCRIPTION_PATH, VISIBILITY_PATH, guardTarget, isPublicPath } from '../lib/access.js'
import { demoLockedSection, demoProfile } from '../lib/demo.js'

// Adresses : le nom anglais du menu, en minuscules, sous sa rubrique (convention et anciennes adresses : legacyPaths.js)

// Vue de chaque méthode de la rubrique Plan (clés de lib/planMenu.js)
const PLAN_VIEWS: Record<string, () => Promise<unknown>> = {
  monteCarlo: () => import('../views/ProjectionMonteCarloPage.vue'),
  scenarios: () => import('../views/ProjectionScenariosPage.vue'),
  bootstrap: () => import('../views/ProjectionBootstrapPage.vue'),
  regimes: () => import('../views/ProjectionRegimesPage.vue'),
  macro: () => import('../views/ProjectionMacroPage.vue'),
  stress: () => import('../views/RiskStressPage.vue'),
  backtest: () => import('../views/RiskBacktestPage.vue'),
  parametric: () => import('../views/RiskParametricPage.vue'),
  fire: () => import('../views/FirePage.vue'),
  estate: () => import('../views/EstatePage.vue'),
}

const routes: RouteRecordRaw[] = [
  { path: '/', name: 'Home', component: HeroSection, meta: { titleKey: 'pages.home' } },
  { path: '/newpage', name: 'NewPage', component: () => import('../views/NewPage.vue'), meta: { titleKey: 'pages.login' } },
  // Pages légales, ouvertes à tous (lib/legalPages.js) : /legal, /privacy, /terms
  ...Object.entries(LEGAL_PATHS).map(([page, path]): RouteRecordRaw => ({
    path,
    name: `Legal-${page}`,
    component: () => import('../views/LegalPage.vue'),
    props: { page },
    meta: { titleKey: `pages.${page}` },
  })),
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
    // (lib/hiddenCharts.js) : graphiques de Charts, de Plan et de Macro, rubriques de Resources. /visibility ouvre Charts.
    path: VISIBILITY_PATH,
    component: () => import('../views/VisibilityLayout.vue'),
    children: [
      { path: '', redirect: `${VISIBILITY_PATH}/charts` },
      { path: 'charts', name: 'Visibility-charts', component: () => import('../views/OwnerChartsPage.vue'), meta: { titleKey: 'pages.ownerCharts' } },
      ...(['plan', 'macro', 'resources'] as const).map((kind) => ({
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
    // du jour (ton patrimoine, sa variation et d'où elle vient).
    // Pages qui réunissent plusieurs graphiques, puis la page d'un graphique seul (/charts/<slug>).
    path: '/charts',
    component: () => import('../views/GraphiquesLayout.vue'),
    children: [
      { path: '', name: 'EchartPage', redirect: '/charts/snapshot' },
      { path: 'flow', name: 'PortfolioFlow', component: () => import('../views/PortfolioFlowPage.vue'), meta: { titleKey: 'pages.flow' } },
      { path: 'snapshot', name: 'PortfolioSnapshot', component: () => import('../views/SnapshotPage.vue'), meta: { titleKey: 'pages.snapshot' } },
      { path: 'performance', name: 'Performance', component: () => import('../views/PerformancePage.vue'), meta: { titleKey: 'pages.performance' } },
      { path: 'annual-review', name: 'AnnualReview', component: () => import('../views/AnnualReviewPage.vue'), meta: { titleKey: 'pages.annualReview' } },
      { path: 'taxes', name: 'Taxes', component: () => import('../views/TaxesPage.vue'), meta: { titleKey: 'pages.taxes' } },
      { path: 'month-review', name: 'MonthReview', component: () => import('../views/MonthReviewPage.vue'), meta: { titleKey: 'pages.monthReview' } },
      { path: 'strategy', name: 'Strategy', component: () => import('../views/StrategyPage.vue'), meta: { titleKey: 'pages.strategy' } },
      { path: 'envelopes', name: 'Envelopes', component: () => import('../views/EnvelopesPage.vue'), meta: { titleKey: 'pages.envelopes' } },
      { path: 'volatility', name: 'Volatility', component: () => import('../views/VolatilityPage.vue'), meta: { titleKey: 'pages.volatility' } },
      // Pas de meta.titleKey : la page du graphique donne elle-même son titre
      { path: ':slug', name: 'ChartPage', component: () => import('../views/GraphiquePage.vue') },
    ],
  },
  {
    // Rubrique Plan : « Your plan » puis quatre pages dans le menu de gauche (PlanLayout.vue), avec leurs méthodes en onglets
    // (lib/planMenu.js, seule source des adresses) : /plan/your-plan, /plan/projection, /plan/risk, /plan/fire,
    // /plan/estate, puis /plan/projection/scenarios… ; /plan ouvre Your plan. Vues : PLAN_VIEWS.
    path: PLAN_PATH,
    component: () => import('../views/PlanLayout.vue'),
    children: [
      { path: '', name: 'Plan', redirect: PLAN_INPUTS_PATH },
      // Page de saisie (« Your plan »), en tête du menu de Plan : hors de PLAN_PAGES, elle n'a ni graphique ni page au PDF
      { path: PLAN_INPUTS_PATH, name: 'PlanInputs', component: () => import('../views/PlanInputsPage.vue'), meta: { titleKey: 'planPages.inputs.title', page: 'inputs' } },
      ...PLAN_METHODS.map((method) => ({
        path: method.to,
        name: `Plan-${method.page.key}-${method.key}`,
        component: PLAN_VIEWS[method.key],
        meta: { titleKey: method.titleKey, page: method.page.key, units: method.units },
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
    // Rubrique Explore, pages hors Macro et Resources : Allocation, en trois onglets (portefeuilles modèles, investisseurs légendaires, comparaison)
    path: '/explore',
    component: () => import('../views/ExploreLayout.vue'),
    children: [
      { path: '', name: 'Explore', redirect: CLASSIC_PATH },
      { path: CLASSIC_PATH, name: 'ExploreClassic', component: () => import('../views/AllocationClassicPage.vue'), meta: { titleKey: 'pages.models' } },
      { path: LEGENDS_PATH, name: 'ExploreLegends', component: () => import('../views/AllocationLegendsPage.vue'), meta: { titleKey: 'pages.legends' } },
      { path: COMPARE_PATH, name: 'ExploreCompare', component: () => import('../views/AllocationComparePage.vue'), meta: { titleKey: 'pages.compare' } },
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
