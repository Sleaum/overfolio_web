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
      'Projection · Compound',
      'Projection · Scenarios',
      'Projection · Bootstrap',
      'Projection · Regimes',
      'Projection · Macro factors',
      'Risk · Stress testing',
      'Risk · Backtesting',
      'Risk · Parametric',
      'FIRE',
      'Estate',
    ])
    expect(PLAN_CATALOG.every((page) => page.charts.length)).toBe(true)
  })

  it('Plan : les identifiants d’avant la réunion de Simulation et de Models sont gardés', () => {
    const plan = ids(PLAN_CATALOG)
    for (const id of ['simulation-monteCarlo-fan', 'simulation-monteCarlo-withdrawals', 'models-target-growth', 'models-fire-path']) {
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
