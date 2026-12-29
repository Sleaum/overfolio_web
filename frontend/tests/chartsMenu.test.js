import { describe, expect, it } from 'vitest'
import { MENU, menuEntryFor, menuKeyFor } from '../src/lib/charts/index.js'
import { CHART_CATALOG } from '../src/lib/chartCatalog.js'
import { sitePages } from '../src/lib/pdfExport.js'

describe('Charts s’ouvre sur Snapshot', () => {
  it('Snapshot en tête du menu, puis Flow et Performance', () => {
    expect(MENU.map((item) => item.key).slice(0, 3)).toEqual(['snapshot', 'flow', 'performance'])
  })

  it('Volatility est un onglet de Performance, pages de ses graphiques comprises', () => {
    expect(MENU.map((item) => item.key)).toEqual(['snapshot', 'flow', 'performance', 'strategy', 'budget'])
    expect(menuEntryFor(menuKeyFor({ path: '/charts/volatility' }))).toBe('performance')
    expect(menuEntryFor(menuKeyFor({ name: 'ChartPage', params: { slug: 'volatility-6-months' } }))).toBe('performance')
  })

  it('Visibility et le PDF suivent le même ordre', () => {
    expect(CHART_CATALOG.map((page) => page.key).slice(0, 4)).toEqual(['snapshot', 'flow', 'annualReview', 'performance'])
    const pages = sitePages()
    expect(pages.indexOf('/charts/snapshot')).toBeLessThan(pages.indexOf('/charts/flow'))
  })

  it('PDF pendant la démo : sans Plan, Macro ni Resources', () => {
    expect(sitePages('')).toEqual(expect.arrayContaining(['/plan/your-plan', '/plan/projection', '/plan/risk']))
    expect(sitePages('')).not.toContain('/plan/fire') // du texte seul, comme Estate
    const demo = sitePages('young')
    expect(demo).toContain('/charts/snapshot')
    expect(demo.filter((path) => /^\/(plan|macro|resources|explore)(\/|$)/.test(path))).toEqual([])
  })
})
