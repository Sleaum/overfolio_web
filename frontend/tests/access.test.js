import { describe, expect, it } from 'vitest'
import { guardTarget, hasFullAccess } from '../src/lib/access.js'

const route = (fullPath) => ({ path: fullPath.split('?')[0], fullPath })
const visitor = { authenticated: false, level: '' }
const member = { authenticated: true, level: 'member' }
const full = { authenticated: true, level: 'full' }
const owner = { authenticated: true, level: 'full', owner: true }

describe("garde du routeur selon le niveau d'accès", () => {
  it('présentation, connexion et Resources : pour tous', () => {
    for (const session of [visitor, member, full]) {
      expect(guardTarget(route('/'), session)).toBe(true)
      expect(guardTarget(route('/newpage'), session)).toBe(true)
      expect(guardTarget(route('/resources'), session)).toBe(true)
      expect(guardTarget(route('/resources/bitcoin'), session)).toBe(true)
    }
    expect(guardTarget(route('/resourcesx'), visitor)).toEqual({ path: '/newpage', query: { next: '/resourcesx' } })
  })

  it('sans session : toute autre page mène à la connexion, puis revient', () => {
    expect(guardTarget(route('/googlesheet'), visitor)).toEqual({ path: '/newpage', query: { next: '/googlesheet' } })
    expect(guardTarget(route('/charts/flow?annee=2026'), visitor)).toEqual({ path: '/newpage', query: { next: '/charts/flow?annee=2026' } })
  })

  it('membre : GoogleSheet et abonnement ; le reste mène à l’abonnement, puis revient', () => {
    expect(guardTarget(route('/googlesheet'), member)).toBe(true)
    expect(guardTarget(route('/googlesheet/tutorial'), member)).toBe(true)
    expect(guardTarget(route('/abonnement'), member)).toBe(true)
    for (const path of ['/charts/flow', '/simulation', '/models/target', '/page-inconnue']) {
      expect(guardTarget(route(path), member)).toEqual({ path: '/abonnement', query: { next: path } })
    }
  })

  it('membre en mode démo : Charts aussi, rien de plus', () => {
    expect(guardTarget(route('/googlesheet/demo'), member)).toBe(true)
    for (const path of ['/charts', '/charts/flow', '/charts/strategy', '/charts/repartition-des-actifs']) {
      expect(guardTarget(route(path), member, 'young')).toBe(true)
    }
    for (const path of ['/simulation', '/models/target']) {
      expect(guardTarget(route(path), member, 'young')).toEqual({ path: '/abonnement', query: { next: path } })
    }
    expect(guardTarget(route('/charts/flow'), visitor, 'young')).toEqual({ path: '/newpage', query: { next: '/charts/flow' } })
  })

  it('accès complet : tout le site', () => {
    for (const path of ['/googlesheet', '/charts/flow', '/simulation', '/models', '/abonnement']) {
      expect(guardTarget(route(path), full)).toBe(true)
    }
    expect([visitor, member, full].map(hasFullAccess)).toEqual([false, false, true])
  })

  it('page Admin : propriétaire seulement ; les autres comptes vont à l’accueil', () => {
    expect(guardTarget(route('/owner'), owner)).toBe(true)
    expect(guardTarget(route('/owner'), full)).toEqual({ path: '/' })
    expect(guardTarget(route('/owner'), member)).toEqual({ path: '/' })
    expect(guardTarget(route('/owner'), visitor)).toEqual({ path: '/newpage', query: { next: '/owner' } })
    for (const path of ['/visibility', '/visibility/charts', '/visibility/resources']) {
      expect(guardTarget(route(path), owner)).toBe(true)
      expect(guardTarget(route(path), full)).toEqual({ path: '/' })
      expect(guardTarget(route(path), member)).toEqual({ path: '/' })
    }
  })
})
