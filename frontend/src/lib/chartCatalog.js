// Catalogue des graphiques de la rubrique Charts, page par page, pour la page « Chart visibility » (/owner/charts) :
// chaque graphique a un identifiant stable (lib/hiddenCharts.js) et un titre dans la langue active.

import { MENU_NAMES } from '../i18n/menu.js'
import { t } from '../i18n/index.js'
import { ATTRIBUTES } from './strategy.js'
import { FLOW_CHARTS, SNAPSHOT_CHARTS, ENVELOPE_CHARTS, VOLATILITY_BOTTOM, STATIC_CHARTS } from './charts/index.js'
import { VOLATILITY_ID } from './hiddenCharts.js'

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
  { key: 'flow', title: MENU_NAMES.flow, charts: FLOW_CHARTS.map(fromSpec) },
  {
    key: 'snapshot',
    title: MENU_NAMES.snapshot,
    charts: [
      own('snapshot-donut', 'chartVisibility.snapshotDonut'),
      own('snapshot-triangle', 'snapshotPage.triangle.title'),
      ...SNAPSHOT_CHARTS.map(fromSpec),
    ],
  },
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
      own('strategy-instrument', 'strategy.rings.instruments'),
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

