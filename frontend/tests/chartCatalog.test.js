import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { CHART_CATALOG, MACRO_CATALOG, PLAN_CATALOG, RESOURCES_CATALOG } from '../src/lib/chartCatalog.js'
import { RESOURCE_ASSETS, sectionsFor } from '../src/lib/resources.js'

const ids = (catalog) => catalog.flatMap((page) => page.charts.map((chart) => chart.id))

describe('catalogues des éléments masquables (Charts, Plan, Macro et Resources)', () => {
  it('chaque identifiant est unique, toutes pages Admin confondues (une seule liste en base)', () => {
    const all = [CHART_CATALOG, PLAN_CATALOG, MACRO_CATALOG, RESOURCES_CATALOG].flatMap(ids)
    expect(new Set(all).size).toBe(all.length)
    expect(all.length).toBeLessThanOrEqual(200) // MAX_HIDDEN du serveur (ownerpanel/models.py)
    expect(all.every((id) => id.length <= 80)).toBe(true)
  })

  it('Plan : Your plan puis une carte par méthode, dans l’ordre du menu et des onglets, chacune avec ses graphiques', () => {
    expect(PLAN_CATALOG.map((page) => page.title)).toEqual([
      'Your plan',
      'Projection · Monte Carlo',
      'Projection · Scenarios',
      'Projection · Bootstrap',
      'Projection · Regimes',
      'Projection · Macro factors',
      'Risk · Stress testing',
      'Risk · Backtesting',
      'Risk · Parametric',
    ])
    expect(PLAN_CATALOG.every((page) => page.charts.length)).toBe(true)
  })

  it('Plan : les identifiants d’avant la réunion de Simulation et de Models sont gardés', () => {
    const plan = ids(PLAN_CATALOG)
    for (const id of ['simulation-monteCarlo-fan', 'models-target-growth', 'models-fire-pensions']) {
      expect(plan).toContain(id)
    }
    expect(ids(MACRO_CATALOG)).toContain('models-classic-pies') // Classic est passé dans Explore
    expect(ids(CHART_CATALOG)).toContain('snapshot-triangle') // revenu sur Snapshot
  })

  it('Resources : une page par actif, une ligne par format présent sur la page', () => {
    expect(RESOURCES_CATALOG.map((page) => page.key)).toEqual(RESOURCE_ASSETS.map((asset) => asset.key))
    for (const page of RESOURCES_CATALOG) {
      const formats = [...new Set(sectionsFor(page.key).map((section) => section.format))]
      expect(page.charts.map((chart) => chart.id)).toEqual(formats.map((format) => `resources-${page.key}-${format}`))
    }
  })
})

// Chaque graphique dessiné par un composant : combien, et par quels identifiants de Visibility il se masque.
// Un graphique ajouté : son interrupteur dans lib/chartCatalog.js, `isChartVisible` autour de lui, puis sa ligne ici.
// `via` : composant commun ou graphique laissé toujours affiché, avec la raison.
const DRAWN = {
  'components/AnnualIncome.vue': { charts: 1, ids: ['annual-review-income'] },
  'components/TriangleCard.vue': { charts: 1, via: 'masqué par SnapshotPage (snapshot-triangle)' },
  'components/UsageSplit.vue': { charts: 1, ids: ['snapshot-usage-rings'] },
  'components/AssetRing.vue': { charts: 1, via: 'anneau commun : chaque page qui le montre est comptée ici' },
  'components/landing/HeroPreview.vue': { charts: 1, via: 'aperçu de la page d’accueil, données fictives' },
  'components/macro/MacroChartCard.vue': { charts: 1, via: 'masqué par sa prop id (test des cartes de Macro)' },
  'components/models/DiversifierFrontier.vue': { charts: 1, via: 'masqué par RiskParametricPage (simulation-parametric-diversifier)' },
  'components/plan/LifePlan.vue': { charts: 2, ids: ['plan-life-wealth', 'models-target-growth'] },
  'components/plan/PensionCurves.vue': { charts: 1, ids: ['models-fire-pensions'] },
  'components/plan/PlanTarget.vue': { charts: 2, ids: ['models-target-pies'] },
  'components/charts/BaseChart.vue': { charts: 1, via: 'composant commun' },
  'components/charts/ChartCard.vue': { charts: 1, via: 'masqué par ChartGroup (slug du graphique)' },
  'components/charts/ChartPanel.vue': { charts: 1, via: 'masqué par PerformancePage (performance-…)' },
  'components/charts/ChartView.vue': { charts: 1, via: 'masqué par GraphiquePage (slug du graphique)' },
  'components/charts/StrategyCard.vue': { charts: 1, via: 'masqué par StrategyPage (strategy-…)' },
  'components/charts/WorldMapCard.vue': { charts: 1, via: 'masqué par StrategyPage (strategy-map)' },
  'views/AllocationComparePage.vue': { charts: 2, via: 'ton anneau et les mini-camemberts des modèles, toujours affichés' },
  // Deux : les camemberts des modèles, dans le tableau et dans les cartes
  'views/AllocationClassicPage.vue': { charts: 2, ids: ['models-classic-pies'] },
  'views/MacroOverviewPage.vue': { charts: 1, ids: ['macro-overview-clock'] },
  'views/ProjectionBootstrapPage.vue': { charts: 1, ids: ['simulation-bootstrap-fan'] },
  'views/ProjectionMacroPage.vue': { charts: 2, ids: ['simulation-macro-factors', 'simulation-macro-fan'] },
  'views/ProjectionMonteCarloPage.vue': { charts: 1, ids: ['simulation-monteCarlo-fan'] },
  'views/ProjectionRegimesPage.vue': { charts: 2, ids: ['simulation-regimes-history', 'simulation-regimes-fan'] },
  'views/ProjectionScenariosPage.vue': { charts: 1, ids: ['simulation-scenarios-curves'] },
  'views/RiskBacktestPage.vue': { charts: 1, ids: ['simulation-backtest-curves'] },
  // La carte du diversifiant est un composant à part, masqué d'ici
  'views/RiskParametricPage.vue': { charts: 1, ids: ['simulation-parametric-frontier', 'simulation-parametric-diversifier'] },
  'views/RiskStressPage.vue': { charts: 1, ids: ['simulation-stress-crises'] },
  'views/SnapshotPage.vue': { charts: 1, ids: ['snapshot-donut', 'snapshot-triangle'] },
}

describe('aucun graphique oublié dans Visibility', () => {
  const root = fileURLToPath(new URL('../src/', import.meta.url))
  const sources = Object.fromEntries(
    readdirSync(root, { recursive: true })
      .map((file) => String(file).replaceAll('\\', '/'))
      .filter((file) => file.endsWith('.vue'))
      .map((file) => [file, readFileSync(root + file, 'utf8')]),
  )
  const known = new Set([CHART_CATALOG, PLAN_CATALOG, MACRO_CATALOG, RESOURCES_CATALOG].flatMap(ids))

  it('chaque composant qui dessine un graphique est connu, avec le bon nombre de graphiques', () => {
    const found = {}
    for (const [file, source] of Object.entries(sources)) {
      const charts = source.match(/<(BaseChart|VChart|AssetRing|MiniPie)\b/g)?.length ?? 0
      if (charts) found[file] = charts
    }
    expect(found).toEqual(Object.fromEntries(Object.entries(DRAWN).map(([file, { charts }]) => [file, charts])))
  })

  it('chaque graphique masquable lit son identifiant, présent dans Visibility', () => {
    for (const [file, { ids: expected = [], via }] of Object.entries(DRAWN)) {
      expect(expected.length > 0 || Boolean(via), file).toBe(true)
      for (const id of expected) {
        expect(known.has(id), id).toBe(true)
        expect(sources[file], `${file} : ${id}`).toContain(`isChartVisible('${id}')`)
      }
    }
  })

  it('aucun identifiant lu par une page ne manque dans Visibility', () => {
    for (const source of Object.values(sources)) {
      for (const [, id] of source.matchAll(/isChartVisible\('([^']+)'\)/g)) expect(known.has(id), id).toBe(true)
    }
  })

  it('cartes de Macro : les mêmes identifiants sur les pages et dans Visibility', () => {
    const cards = Object.values(sources).flatMap((source) => [...source.matchAll(/<MacroChartCard[^>]*?\sid="([^"]+)"/g)].map((match) => match[1]))
    const listed = ids(MACRO_CATALOG).filter((id) => id.startsWith('macro-') && id !== 'macro-overview-clock')
    expect(cards.sort()).toEqual(listed.sort())
  })
})
