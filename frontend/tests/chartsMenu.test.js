import { describe, expect, it } from 'vitest'
import { MENU } from '../src/lib/charts/index.js'
import { CHART_CATALOG } from '../src/lib/chartCatalog.js'
import { sitePages } from '../src/lib/pdfExport.js'

describe('Charts s’ouvre sur Snapshot', () => {
  it('Snapshot en tête du menu, puis Flow et Performance', () => {
    expect(MENU.map((item) => item.key).slice(0, 3)).toEqual(['snapshot', 'flow', 'performance'])
  })

  it('Visibility et le PDF suivent le même ordre', () => {
    expect(CHART_CATALOG.map((page) => page.key).slice(0, 3)).toEqual(['snapshot', 'flow', 'performance'])
    const pages = sitePages()
    expect(pages.indexOf('/charts/snapshot')).toBeLessThan(pages.indexOf('/charts/flow'))
  })

  it('PDF pendant la démo : sans Plan, Macro ni Resources', () => {
    expect(sitePages('')).toEqual(expect.arrayContaining(['/plan/allocation', '/plan/projection', '/plan/projection/compound', '/plan/risk', '/plan/fire', '/plan/estate']))
    const demo = sitePages('young')
    expect(demo).toContain('/charts/snapshot')
    expect(demo.filter((path) => /^\/(plan|macro|resources|explore)(\/|$)/.test(path))).toEqual([])
  })
})
