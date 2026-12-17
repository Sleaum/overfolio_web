import { describe, expect, it } from 'vitest'
import { guardTarget } from '../src/lib/access.js'
import { ALL_PAGE_IDS, hiddenPageTarget } from '../src/lib/hiddenPages.js'

const route = (path, query = {}) => ({ path, fullPath: path, query })
const full = { authenticated: true, level: 'full', owner: false }

describe('pages masquées pour tous (Page visibility)', () => {
  it('connaît les pages des trois rubriques, une seule fois chacune', () => {
    expect(ALL_PAGE_IDS).toContain('simulation-monteCarlo')
    expect(ALL_PAGE_IDS).toContain('models-target')
    expect(ALL_PAGE_IDS).toContain('resources-general')
    expect(new Set(ALL_PAGE_IDS).size).toBe(ALL_PAGE_IDS.length)
  })

  it('une page affichée s\'ouvre', () => {
    expect(hiddenPageTarget('/simulation/backtesting', ['simulation-regimes'])).toBeNull()
    expect(hiddenPageTarget('/charts/flow', ['simulation-regimes'])).toBeNull()
  })

  it('une page masquée mène à la première page encore affichée de sa rubrique', () => {
    expect(hiddenPageTarget('/simulation', ['simulation-monteCarlo'])).toEqual({ path: '/simulation/backtesting' })
    expect(hiddenPageTarget('/models/target', ['models-target'])).toEqual({ path: '/models' })
    expect(hiddenPageTarget('/resources/crypto', ['resources-crypto'])).toEqual({ path: '/resources' })
  })

  it("une rubrique sans aucune page affichée mène à l'accueil", () => {
    expect(hiddenPageTarget('/models', ['models-target', 'models-classic'])).toEqual({ path: '/' })
  })

  it('la garde du routeur applique le masquage, même pour un visiteur de Resources', () => {
    const visitor = { authenticated: false, hiddenPages: ['resources-stocks'] }
    expect(guardTarget(route('/resources/stocks'), visitor)).toEqual({ path: '/resources', query: {} })
    expect(guardTarget(route('/resources/bonds'), visitor)).toBe(true)
    const owner = { ...full, owner: true, hiddenPages: ['simulation-stress'] }
    expect(guardTarget(route('/simulation/stress-testing', { a: '1' }), owner)).toEqual({ path: '/simulation', query: { a: '1' } })
    expect(guardTarget(route('/owner/pages'), owner)).toBe(true)
    expect(guardTarget(route('/owner/pages'), full)).toEqual({ path: '/' })
  })
})
