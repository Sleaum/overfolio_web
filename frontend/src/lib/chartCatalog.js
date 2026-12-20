// Catalogues des éléments que le propriétaire peut masquer pour tous, page par page : graphiques de Charts (page
// /visibility/charts), de Simulation, de Models et de Macro (/visibility/simulation, /visibility/models, /visibility/macro),
// rubriques des pages de Resources (« Resources visibility »). Chaque élément a un identifiant stable
// (lib/hiddenCharts.js) et un titre dans la langue active.

import { MENU_NAMES } from '../i18n/menu.js'
import { t } from '../i18n/index.js'
import { ATTRIBUTES } from './strategy.js'
import { FLOW_CHARTS, SNAPSHOT_CHARTS, ENVELOPE_CHARTS, VOLATILITY_BOTTOM, STATIC_CHARTS } from './charts/index.js'
import { VOLATILITY_ID, resourceSectionId } from './hiddenCharts.js'
import { RESOURCE_ASSETS, RESOURCE_FORMATS, resourcesFor } from './resources.js'

const fromSpec = (spec) => ({
  id: spec.slug,
  get title() {
    return spec.title
  },
})
const own = (id, key) => ({
  id,
  get title() {
    return t(key)
  },
})

/** Graphiques de la rubrique Charts, page par page, dans l'ordre des pages et du menu. */
export const CHART_CATALOG = [
  {
    key: 'snapshot',
    title: MENU_NAMES.snapshot,
    charts: [
      own('snapshot-alerts', 'monthAlerts.title'),
      own('snapshot-donut', 'chartVisibility.snapshotDonut'),
      own('snapshot-bridge', 'snapshotPage.bridge.title'),
      own('snapshot-target', 'snapshotPage.target.title'),
      ...SNAPSHOT_CHARTS.map(fromSpec),
    ],
  },
  { key: 'flow', title: MENU_NAMES.flow, charts: FLOW_CHARTS.map(fromSpec) },
  {
    key: 'performance',
    title: MENU_NAMES.performance,
    charts: [
      own('performance-wealth', 'performancePage.wealthTitle'),
      own('performance-compare', 'performancePage.compareTitle'),
      own('performance-growth', 'performancePage.growthTitle'),
      own('performance-drawdown', 'performancePage.drawdownTitle'),
      own('performance-years', 'performancePage.yearsTitle'),
      own('performance-months', 'performancePage.monthsTitle'),
    ],
  },
  { key: 'envelopes', title: MENU_NAMES.envelopes, charts: ENVELOPE_CHARTS.map(fromSpec) },
  {
    key: 'strategy',
    title: MENU_NAMES.strategy,
    charts: [
      own('strategy-map', 'strategyMap.title'),
      ...ATTRIBUTES.map((attr) => ({
        id: `strategy-${attr.key}`,
        get title() {
          return attr.title
        },
      })),
    ],
  },
  {
    key: 'volatility',
    title: MENU_NAMES.volatility,
    charts: [own(VOLATILITY_ID, 'chartVisibility.volatilityPeriods'), ...VOLATILITY_BOTTOM.map(fromSpec)],
  },
  { key: 'budget', title: MENU_NAMES.budget, charts: STATIC_CHARTS.map(fromSpec) },
]

/** Tous les identifiants connus. */
export const ALL_CHART_IDS = CHART_CATALOG.flatMap((page) => page.charts.map((chart) => chart.id))


// ---- Rubrique Visibility : pages Simulation, Models, Macro et Resources (/visibility/simulation, /models, /macro, /resources)
// Même liste de masqués que Charts (lib/hiddenCharts.js) ; identifiants préfixés par la rubrique et la page.

/** Graphiques des pages de Simulation, page par page (dans l'ordre du menu). Masqué : toute sa carte disparaît. */
export const SIMULATION_CATALOG = [
  {
    key: 'monteCarlo',
    charts: [own('simulation-monteCarlo-fan', 'simulationPage.fanTitle'), own('simulation-monteCarlo-withdrawals', 'simulationPage.withdrawals.chartName')],
  },
  { key: 'scenarios', charts: [own('simulation-scenarios-curves', 'scenariosPage.chart.title')] },
  { key: 'stress', charts: [own('simulation-stress-crises', 'stressPage.chart.title')] },
  { key: 'backtest', charts: [own('simulation-backtest-curves', 'chartVisibility.items.backtestCurves')] },
  { key: 'parametric', charts: [own('simulation-parametric-frontier', 'parametricPage.frontier.title')] },
  { key: 'bootstrap', charts: [own('simulation-bootstrap-fan', 'bootstrapPage.chart.title')] },
  {
    key: 'regimes',
    charts: [own('simulation-regimes-history', 'regimesPage.regimes.title'), own('simulation-regimes-fan', 'regimesPage.chart.title')],
  },
  {
    key: 'macro',
    charts: [own('simulation-macro-factors', 'macroPage.factors.title'), own('simulation-macro-fan', 'macroPage.chart.title')],
  },
].map((page) => ({ ...page, title: MENU_NAMES[page.key] }))

/** Graphiques des pages de Models. */
export const MODELS_CATALOG = [
  {
    key: 'target',
    charts: [
      own('models-target-pies', 'chartVisibility.items.targetPies'),
      // Identifiant d'origine (le triangle était sur Snapshot) : un choix de Visibility déjà fait reste
      own('snapshot-triangle', 'triangle.title'),
      own('models-target-growth', 'chartVisibility.items.targetGrowth'),
    ],
  },
  {
    key: 'fire',
    charts: [
      own('models-fire-income', 'chartVisibility.items.fireIncome'),
      own('models-fire-path', 'chartVisibility.items.firePath'),
      own('models-fire-savings', 'chartVisibility.items.fireSavings'),
      own('models-fire-pensions', 'chartVisibility.items.firePensions'),
    ],
  },
  {
    key: 'estate',
    charts: [
      own('models-estate-children', 'chartVisibility.items.estateChildren'),
      own('models-estate-assets', 'chartVisibility.items.estateAssets'),
      own('models-estate-gifts', 'chartVisibility.items.estateGifts'),
      own('models-estate-generations', 'chartVisibility.items.estateGenerations'),
    ],
  },
  { key: 'classic', charts: [own('models-classic-pies', 'chartVisibility.items.classicPies')] },
].map((page) => ({ ...page, title: MENU_NAMES[page.key] }))

/** Graphiques des pages de Macro ; titre de chaque page : son entrée du menu (préfixe mac_). */
export const MACRO_CATALOG = [
  { key: 'overview', charts: [own('macro-overview-clock', 'macroBoard.overview.clockTitle')] },
  {
    key: 'rates',
    charts: [
      own('macro-rates-policy', 'macroBoard.rates.policyTitle'),
      own('macro-rates-long', 'macroBoard.rates.longTitle'),
      own('macro-rates-slope', 'macroBoard.rates.slopeTitle'),
    ],
  },
  {
    key: 'inflation',
    charts: [
      own('macro-inflation-headline', 'macroBoard.inflation.headlineTitle'),
      own('macro-inflation-core', 'macroBoard.inflation.coreTitle'),
      own('macro-inflation-real', 'macroBoard.inflation.realTitle'),
    ],
  },
  {
    key: 'labor',
    charts: [
      own('macro-labor-unemployment', 'macroBoard.labor.unemploymentTitle'),
      own('macro-labor-sahm', 'macroBoard.labor.sahmTitle'),
      own('macro-labor-growth', 'macroBoard.labor.growthTitle'),
    ],
  },
  {
    key: 'leading',
    charts: [
      own('macro-leading-cli', 'macroBoard.leading.cliTitle'),
      own('macro-leading-business', 'macroBoard.leading.businessTitle'),
      own('macro-leading-consumer', 'macroBoard.leading.consumerTitle'),
    ],
  },
  {
    key: 'markets',
    charts: [own('macro-markets-equities', 'macroBoard.markets.equitiesTitle'), own('macro-markets-others', 'macroBoard.markets.othersTitle')],
  },
  {
    key: 'megatrends',
    charts: [
      own('macro-megatrends-population', 'macroBoard.megatrends.populationTitle'),
      own('macro-megatrends-ageing', 'macroBoard.megatrends.ageingTitle'),
      own('macro-megatrends-weight', 'macroBoard.megatrends.weightTitle'),
      own('macro-megatrends-debt', 'macroBoard.megatrends.debtTitle'),
    ],
  },
].map((page) => ({ ...page, title: MENU_NAMES[`mac_${page.key}`] }))

/** Rubriques de chaque page de Resources : les formats qu'elle propose (dans l'ordre de RESOURCE_FORMATS). */
export const RESOURCES_CATALOG = RESOURCE_ASSETS.map((asset) => ({
  key: asset.key,
  title: asset.title,
  charts: RESOURCE_FORMATS.filter((format) => resourcesFor(asset.key, { format }).length).map((format) => ({
    id: resourceSectionId(asset.key, format),
    get title() {
      return t(`resources.formats.${format}`)
    },
  })),
}))
