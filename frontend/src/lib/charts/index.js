// Registre des graphiques et du menu de la rubrique Graphiques.
//
// - GROUPS : les pages qui réunissent des graphiques (Portfolio Flow, Snapshot, Enveloppes, Volatilité), chacun dans une carte.
// - allCharts() : tous les graphiques qui ont leur propre page /charts/<slug> (Flux du budget et ceux des GROUPS).
//   Ceux de Volatility suivent les périodes choisies sur la page (lib/volatilityWindows.js) ; l'adresse d'une autre
//   période (volatility-6-months) s'ouvre aussi.
// - MENU : les entrées du menu de gauche (GraphiquesLayout.vue, par visibleMenu() : sans un graphique masqué pour tous),
//   dans l'ordre d'affichage ; /charts ouvre la première.
//   Leur nom est toujours en anglais (i18n/menu.js), non traduit.
// Pour ajouter un graphique : créer un fichier de spécification (voir budgetFlow.js), puis l'ajouter à un groupe
// (il apparaît sur la page du groupe) ou à STATIC_CHARTS avec une entrée dans MENU.

import budgetFlow from './budgetFlow.js'
import correlation from './correlation.js'
import trendGap from './trendGap.js'
import { ENVELOPE_CHARTS } from './envelopes.js'
import flowAllocation from './flowAllocation.js'
import flowAssets from './flowAssets.js'
import flowCurrency from './flowCurrency.js'
import flowDebts from './flowDebts.js'
import flowTrend from './flowTrend.js'
import inout from './inout.js'
import subAssetPerformance from './subAssetPerformance.js'
import { monthsOfSlug, volatilityChart, volatilityCharts } from './volatility.js'
import { volatilityMonths } from '../volatilityWindows.js'
import { t } from '../../i18n/index.js'
import { MENU_NAMES } from '../../i18n/menu.js'
import { isSlugVisible, visibleSpecs } from '../hiddenCharts.js'

// Les graphiques « Portfolio Flow » sont regroupés sur la page /charts/flow
// (« Tes dettes » ne s'y affiche qu'en mode Brut du bouton Brut / Net)
// La variation mensuelle (monthly-change) n'y est plus : la performance par mois, versements mis à part, est sur
// Performance ; son ancienne adresse y mène (router/legacyPaths.js).
// « Patrimoine et tendance » d'abord : la trajectoire, puis le détail (répartition, types, mouvements, crédits), et
// « Patrimoine par devise » juste après, seulement avec deux devises ou plus (flowCurrency.js, `hidden`).
export const FLOW_CHARTS = [flowTrend, flowCurrency, flowAllocation, flowAssets, inout, flowDebts]
export { ENVELOPE_CHARTS }
// Graphique de la page Snapshot (sous « Variation du patrimoine ») : variation par sous-type
export const SNAPSHOT_CHARTS = [subAssetPerformance]

/** Graphiques de Volatility des périodes choisies (réactif : à lire dans un computed). */
export const volatilityChartList = () => volatilityCharts(volatilityMonths.value)
// En bas de la page Volatility, après les graphiques des périodes : écart de chaque placement à sa moyenne, puis
// corrélation entre les placements
export const VOLATILITY_BOTTOM = [trendGap, correlation]

const PORTFOLIO_FLOW = { key: 'flow', titleKey: 'pages.flow', to: '/charts/flow', charts: FLOW_CHARTS }
const ENVELOPES = { key: 'envelopes', titleKey: 'pages.envelopes', to: '/charts/envelopes', charts: ENVELOPE_CHARTS }
const VOLATILITY = {
  key: 'volatility',
  titleKey: 'pages.volatility',
  to: '/charts/volatility',
  get charts() {
    return [...volatilityChartList(), ...VOLATILITY_BOTTOM]
  },
  has: (slug) => VOLATILITY_BOTTOM.some((chart) => chart.slug === slug) || monthsOfSlug(slug) !== null, // toute période, même non choisie
}
const SNAPSHOT = { key: 'snapshot', titleKey: 'pages.snapshot', to: '/charts/snapshot', charts: SNAPSHOT_CHARTS }
export const GROUPS = [PORTFOLIO_FLOW, SNAPSHOT, ENVELOPES, VOLATILITY]

export const STATIC_CHARTS = [budgetFlow]

/** Tous les graphiques qui ont leur page (Volatility : périodes choisies). */
export const allCharts = () => [...STATIC_CHARTS, ...GROUPS.flatMap((group) => group.charts)]

const groupOf = (slug) =>
  GROUPS.find((group) => group.has?.(slug) || group.charts.some((chart) => chart.slug === slug)) ?? null

/**
 * Pages réunies sous une entrée du menu, en onglets (components/PageTabs.vue) : l'entrée du menu ouvre la première.
 * Chaque page garde son adresse. `beta` : pastille « Bêta » à côté du nom de l'onglet.
 */
export const PAGE_TABS = [
  [
    // Le bilan d'un mois : ce qui a bougé, par sous-type puis par ticker (views/MonthReviewPage.vue)
    { key: 'month-review', to: '/charts/month-review', title: MENU_NAMES.monthReview },
    // Le bilan de l'année : patrimoine d'une fin d'année à l'autre, pont, performance (views/AnnualReviewPage.vue)
    { key: 'annual-review', to: '/charts/annual-review', title: MENU_NAMES.annualReview },
    // L'impôt estimé de l'année, d'après les ventes repérées dans history (views/TaxesPage.vue)
    { key: 'taxes', to: '/charts/taxes', title: MENU_NAMES.taxes, beta: true },
    { key: 'performance', to: '/charts/performance', title: MENU_NAMES.performance },
    // Quels placements ont bougé, et lesquels bougent ensemble (views/VolatilityPage.vue)
    { key: VOLATILITY.key, to: VOLATILITY.to, title: MENU_NAMES.volatility },
  ],
  [
    { key: 'strategy', to: '/charts/strategy', title: MENU_NAMES.strategy },
    { key: ENVELOPES.key, to: ENVELOPES.to, title: MENU_NAMES.envelopes },
  ],
]

/** Entrée du menu qui porte la page `key` : elle-même, ou l'onglet de son groupe qui a une entrée dans MENU. */
export const menuEntryFor = (key) =>
  PAGE_TABS.find((tabs) => tabs.some((tab) => tab.key === key))?.find((tab) => MENU.some((item) => item.key === tab.key))?.key ?? key

/**
 * Entrées du menu de la rubrique Graphiques : d'abord Snapshot, le bilan du jour, où /charts mène (router/index.ts) ;
 * puis l'historique (Flow), ce que tes placements ont rapporté (Performance, qui s'ouvre sur
 * Month review, avec Annual review, Taxes, Performance et Volatility en onglets), le détail (Strategy, avec Envelopes en onglet)
 * et Budget.
 */
export const MENU = [
  {
    key: 'snapshot',
    to: '/charts/snapshot',
    title: MENU_NAMES.snapshot,
  },
  {
    key: PORTFOLIO_FLOW.key,
    to: PORTFOLIO_FLOW.to,
    title: MENU_NAMES.flow,
  },
  {
    // Ce que tes placements ont rapporté, versements mis à part (views/PerformancePage.vue, lib/returns.js)
    // L'entrée ouvre son premier onglet, Month review
    key: 'performance',
    to: '/charts/month-review',
    title: MENU_NAMES.performance,
  },
  {
    key: 'strategy',
    to: '/charts/strategy',
    title: MENU_NAMES.strategy,
  },
  {
    key: budgetFlow.slug,
    to: { name: 'ChartPage', params: { slug: budgetFlow.slug } },
    title: MENU_NAMES.budget,
    chart: budgetFlow.slug, // entrée qui est un graphique : retirée du menu s'il est masqué pour tous
  },
]

/** Menu de la rubrique Graphiques, sans les graphiques masqués pour tous (réactif : à lire dans un computed). */
export const visibleMenu = () => MENU.filter((item) => !item.chart || isSlugVisible(item.chart))

/**
 * Page de la route (menuEntryFor donne l'entrée du menu à mettre en avant) : la page elle-même, ou, pour /charts/<slug>,
 * la page qui regroupe ce graphique (Portfolio Flow, Enveloppes, Volatilité) ou le graphique lui-même (Flux du budget).
 */
export function menuKeyFor(route) {
  if (route.name === 'ChartPage') {
    const slug = String(route.params.slug ?? '')
    const group = groupOf(slug)
    if (group) return group.key
    return MENU.some((item) => item.key === slug) ? slug : null
  }
  return [...PAGE_TABS.flat(), ...MENU].find((item) => typeof item.to === 'string' && item.to === route.path)?.key ?? null
}

export const getChart = (slug) => {
  const months = monthsOfSlug(slug)
  return months !== null ? volatilityChart(months) : (allCharts().find((chart) => chart.slug === slug) ?? null)
}

/**
 * Graphiques voisins, pour les liens « précédent » et « suivant » (seulement entre graphiques d'une même page, sans ceux
 * qui sont masqués pour tous).
 */
export function neighbours(slug) {
  const sets = [STATIC_CHARTS, ...GROUPS.map((group) => group.charts)]
  const set = visibleSpecs(sets.find((list) => list.some((chart) => chart.slug === slug)) ?? [])
  const index = set.findIndex((chart) => chart.slug === slug)
  return {
    previous: index > 0 ? set[index - 1] : null,
    next: index >= 0 && index < set.length - 1 ? set[index + 1] : null,
  }
}

/** Page qui regroupe ce graphique (pour le fil d'Ariane), ou null s'il n'appartient à aucune. */
export const parentPage = (slug) => {
  const group = groupOf(slug)
  return group ? { title: t(group.titleKey), to: group.to } : null
}
