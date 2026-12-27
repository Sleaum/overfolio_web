import { describe, expect, it } from 'vitest'
import { guardTarget, hasFullAccess, sheetPath } from '../src/lib/access.js'

const route = (fullPath) => ({ path: fullPath.split('?')[0], fullPath })
const visitor = { authenticated: false, level: '' }
const member = { authenticated: true, level: 'member' }
const full = { authenticated: true, level: 'full' }
const owner = { authenticated: true, level: 'full', owner: true }

describe("garde du routeur selon le niveau d'accès", () => {
  it('présentation et connexion : pour tous', () => {
    for (const session of [visitor, member, full]) {
      expect(guardTarget(route('/'), session)).toBe(true)
      expect(guardTarget(route('/newpage'), session)).toBe(true)
    }
  })

  it('Explore : connexion demandée, puis Resources pour tout compte', () => {
    for (const path of ['/resources', '/resources/bitcoin', '/macro/overview', '/explore/classic']) {
      expect(guardTarget(route(path), visitor)).toEqual({ path: '/newpage', query: { next: path } })
    }
    for (const session of [member, full]) {
      expect(guardTarget(route('/resources'), session)).toBe(true)
      expect(guardTarget(route('/resources/bitcoin'), session)).toBe(true)
    }
    expect(guardTarget(route('/resourcesx'), member)).toEqual({ path: '/abonnement', query: { next: '/resourcesx' } })
  })

  it('sans session : toute autre page mène à la connexion, puis revient', () => {
    expect(guardTarget(route('/googlesheet'), visitor)).toEqual({ path: '/newpage', query: { next: '/googlesheet' } })
    expect(guardTarget(route('/charts/flow?annee=2026'), visitor)).toEqual({ path: '/newpage', query: { next: '/charts/flow?annee=2026' } })
  })

  it('membre : GoogleSheet et abonnement ; le reste mène à l’abonnement, puis revient', () => {
    expect(guardTarget(route('/googlesheet'), member)).toBe(true)
    expect(guardTarget(route('/googlesheet/tutorial'), member)).toBe(true)
    expect(guardTarget(route('/abonnement'), member)).toBe(true)
    for (const path of ['/charts/flow', '/plan/projection', '/plan/your-plan', '/page-inconnue']) {
      expect(guardTarget(route(path), member)).toEqual({ path: '/abonnement', query: { next: path } })
    }
  })

  it('membre en mode démo : Charts aussi, rien de plus', () => {
    expect(guardTarget(route('/googlesheet/demo'), member)).toBe(true)
    for (const path of ['/charts', '/charts/flow', '/charts/strategy', '/charts/repartition-des-actifs']) {
      expect(guardTarget(route(path), member, 'young')).toBe(true)
    }
    expect(guardTarget(route('/googlesheet/monthly-copy'), member, 'young')).toBe(true)
    expect(guardTarget(route('/page-inconnue'), member, 'young')).toEqual({ path: '/abonnement', query: { next: '/page-inconnue' } })
  })

  it('visiteur : Tutorial, Demo et Charts en démo ; Connection et Monthly copy demandent un compte', () => {
    for (const path of ['/googlesheet/tutorial', '/googlesheet/demo']) expect(guardTarget(route(path), visitor)).toBe(true)
    for (const path of ['/charts', '/charts/flow']) {
      expect(guardTarget(route(path), visitor, 'young')).toBe(true)
      expect(guardTarget(route(path), visitor)).toEqual({ path: '/newpage', query: { next: path } })
    }
    for (const path of ['/googlesheet', '/googlesheet/monthly-copy', '/plan/your-plan', '/abonnement', '/owner']) {
      expect(guardTarget(route(path), visitor, 'young')).toEqual({ path: '/newpage', query: { next: path } })
    }
  })

  it('« Sheet » ouvre Demo pour un visiteur, Connection pour un compte', () => {
    expect(sheetPath({ loaded: true, authenticated: false })).toBe('/googlesheet/demo')
    expect(sheetPath({ loaded: true, authenticated: true })).toBe('/googlesheet')
    expect(sheetPath({ loaded: false, authenticated: false })).toBe('/googlesheet') // session pas encore lue
  })

  it('démo en cours : Plan, Macro et Resources fermés, la page Demo dit pourquoi', () => {
    for (const session of [member, full, owner]) {
      expect(guardTarget(route('/plan/projection/scenarios'), session, 'young')).toEqual({ path: '/googlesheet/demo', query: { locked: 'plan' } })
      expect(guardTarget(route('/macro'), session, 'young')).toEqual({ path: '/googlesheet/demo', query: { locked: 'macro' } })
      expect(guardTarget(route('/explore/classic'), session, 'young')).toEqual({ path: '/googlesheet/demo', query: { locked: 'explore' } })
      expect(guardTarget(route('/resources/bitcoin'), session, 'young')).toEqual({ path: '/googlesheet/demo', query: { locked: 'resources' } })
    }
    // Charts, GoogleSheet et Visibility restent ouverts ; sans démo, rien ne change ; un visiteur passe par la connexion
    expect(guardTarget(route('/charts/flow'), full, 'young')).toBe(true)
    expect(guardTarget(route('/googlesheet'), full, 'young')).toBe(true)
    expect(guardTarget(route('/visibility/plan'), owner, 'young')).toBe(true)
    expect(guardTarget(route('/plan/projection'), full, '')).toBe(true)
    expect(guardTarget(route('/resources'), visitor, 'young')).toEqual({ path: '/newpage', query: { next: '/resources' } })
    expect(guardTarget(route('/planx'), full, 'young')).toBe(true)
  })

  it('accès complet : tout le site', () => {
    for (const path of ['/googlesheet', '/charts/flow', '/plan', '/plan/fire', '/abonnement']) {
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
