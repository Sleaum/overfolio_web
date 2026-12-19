import { describe, expect, it } from 'vitest'
import { CHART_CATALOG, MODELS_CATALOG, RESOURCES_CATALOG, SIMULATION_CATALOG } from '../src/lib/chartCatalog.js'
import { SIMULATION_MENU } from '../src/lib/simulationMenu.js'
import { RESOURCE_ASSETS, sectionsFor } from '../src/lib/resources.js'

const ids = (catalog) => catalog.flatMap((page) => page.charts.map((chart) => chart.id))

describe('catalogues des éléments masquables (Chart, Simulation, Models et Resources visibility)', () => {
  it('chaque identifiant est unique, toutes pages Admin confondues (une seule liste en base)', () => {
    const all = [CHART_CATALOG, SIMULATION_CATALOG, MODELS_CATALOG, RESOURCES_CATALOG].flatMap(ids)
    expect(new Set(all).size).toBe(all.length)
    expect(all.length).toBeLessThanOrEqual(200) // MAX_HIDDEN du serveur (ownerpanel/models.py)
    expect(all.every((id) => id.length <= 80)).toBe(true)
  })

  it('Simulation : une carte par méthode du menu, dans le même ordre', () => {
    expect(SIMULATION_CATALOG.map((page) => page.key)).toEqual(SIMULATION_MENU.map((item) => item.key))
  })

  it('Resources : une page par actif, une ligne par format présent sur la page', () => {
    expect(RESOURCES_CATALOG.map((page) => page.key)).toEqual(RESOURCE_ASSETS.map((asset) => asset.key))
    for (const page of RESOURCES_CATALOG) {
      const formats = [...new Set(sectionsFor(page.key).map((section) => section.format))]
      expect(page.charts.map((chart) => chart.id)).toEqual(formats.map((format) => `resources-${page.key}-${format}`))
    }
  })
})

describe('menu de Simulation en deux groupes', () => {
  it('l’essentiel d’abord, puis « Advanced » avant les méthodes avancées', () => {
    expect(SIMULATION_MENU.map((item) => item.key)).toEqual(['monteCarlo', 'scenarios', 'stress', 'backtest', 'parametric', 'bootstrap', 'regimes', 'macro'])
    expect(SIMULATION_MENU.filter((item) => item.section).map((item) => [item.key, item.section])).toEqual([['parametric', 'Advanced']])
  })
})
