// @vitest-environment happy-dom
// Contrat des droits, côté site : un visiteur sans compte ouvre Tutorial, Demo et toute la rubrique Charts en démo. Chaque
// requête doit être une route « visitor » de backend/core/member_routes.json, que le serveur ouvre sans session
// (backend/core/tests_member_routes.py) ; sinon le serveur répondrait 401 et le site l'enverrait à la connexion.
// Le fichier JSON est dans backend/ : hors du contexte de l'image Docker du frontend, le test y est sauté.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

// happy-dom ne dessine pas : un bloc vide à la place des graphiques
vi.mock('vue-echarts', () => ({ default: { name: 'VChart', render: () => null } }))

// Chemin en texte : happy-dom remplace la classe URL, que fs ne reconnaît plus
const ROUTES_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../backend/core/member_routes.json')
const hasRoutes = fs.existsSync(ROUTES_FILE)
const ROUTES = hasRoutes ? JSON.parse(fs.readFileSync(ROUTES_FILE, 'utf8')) : { visitor: [] }

const isVisitorRoute = ({ method, url }) =>
  ROUTES.visitor.some((route) => route.method === method && new RegExp(`^${route.path.replace(/<[^>]+>/g, '[^/]+')}$`).test(new URL(url, 'http://site.test').pathname))

const TABLE = { columns: ['Date', 'Asset', 'Assets Master Currency'], rows: [{ Date: '2026-12-01', Asset: 'crypto', 'Assets Master Currency': 1000 }], row_count: 1, synced_at: '2026-12-01T10:00:00Z' }
function reply(url) {
  const { pathname } = new URL(url, 'http://site.test')
  if (pathname === '/api/auth/me/') return { configured: true, authenticated: false }
  if (pathname === '/api/demo/') return { profiles: [] }
  if (pathname.startsWith('/api/demo/')) return { ...TABLE, name: pathname.split('/')[5] }
  return null
}

const requests = []
beforeAll(() => {
  vi.stubGlobal('fetch', async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url
    requests.push({ method: (init.method ?? 'GET').toUpperCase(), url })
    const body = reply(url)
    return new Response(JSON.stringify(body ?? { code: 'not_found', error: 'absent du faux serveur' }), {
      status: body ? 200 : 404,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  window.scrollTo = () => {}
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
})
afterAll(() => vi.unstubAllGlobals())

const settle = async () => {
  for (let i = 0; i < 12; i += 1) await new Promise((resolve) => setTimeout(resolve, 10))
}

describe.skipIf(!hasRoutes)('visiteur sans compte', () => {
  it('Tutorial, Demo et Charts en démo : seulement des routes ouvertes sans session', async () => {
    const { mount } = await import('@vue/test-utils')
    const { default: App } = await import('../src/App.vue')
    const { default: router } = await import('../src/router/index.ts')
    const { i18n } = await import('../src/i18n/index.js')
    const { startSession } = await import('../src/lib/profile.js')
    const { startDemo, stopDemo } = await import('../src/lib/demo.js')

    document.body.innerHTML = '<div id="app"></div>'
    const wrapper = mount(App, { global: { plugins: [router, i18n], stubs: { 'v-chart': true } }, attachTo: '#app' })
    await startSession()
    const open = async (path) => {
      await router.push(path)
      await settle()
      return router.currentRoute.value.path
    }
    const pages = ['snapshot', 'flow', 'performance', 'month-review', 'annual-review', 'taxes', 'volatility', 'strategy', 'envelopes', 'budget'].map((name) => `/charts/${name}`)
    await open('/')
    expect(wrapper.get('[data-testid="home-start"]').attributes('href')).toBe('/googlesheet/demo') // « Commencer »
    const visited = [await open('/googlesheet/tutorial'), await open('/googlesheet/demo')]
    startDemo('family')
    for (const page of pages) visited.push(await open(page))
    const closed = await open('/googlesheet')
    stopDemo()
    wrapper.unmount()

    expect(visited).toEqual(['/googlesheet/tutorial', '/googlesheet/demo', ...pages]) // pas de renvoi
    expect(closed).toBe('/newpage')
    expect(requests.some(({ url }) => url.includes('/api/demo/family/data/history/'))).toBe(true)
    expect(requests.filter((request) => !isVisitorRoute(request)), 'routes fermées aux visiteurs').toEqual([])
  }, 30_000)
})
