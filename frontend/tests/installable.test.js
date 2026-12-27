import fs from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { manifest, offlinePage } from '../scripts/pwa.js'
import { COLORS } from '../src/lib/theme.js'
import { registerServiceWorker } from '../src/lib/serviceWorker.js'

const texts = Object.fromEntries(
  ['fr', 'en', 'th'].map((lang) => [lang, JSON.parse(fs.readFileSync(new URL(`../src/i18n/${lang}.json`, import.meta.url), 'utf8')).offline]),
)

/** Largeur et hauteur écrites dans l'en-tête d'un PNG. */
function pngSize(file) {
  const data = fs.readFileSync(new URL(`../public${file}`, import.meta.url))
  return `${data.readUInt32BE(16)}x${data.readUInt32BE(20)}`
}

describe('site installable', () => {
  it('le manifeste a ce que Chrome demande, et des icônes à la bonne taille', () => {
    const content = manifest('Phrase')
    expect(content).toMatchObject({ name: 'Overfolio', start_url: '/', display: 'standalone', background_color: COLORS.paper.light })
    for (const icon of content.icons) expect(pngSize(icon.src), icon.src).toBe(icon.sizes)
    expect(content.icons.map((icon) => icon.purpose)).toContain('maskable')
  })

  it('la page hors ligne porte les trois langues et les couleurs du thème', () => {
    const page = offlinePage(texts, { theme: 'cle-theme', locale: 'cle-langue' })
    for (const lang of ['fr', 'en', 'th']) expect(page).toContain(texts[lang].retry)
    expect(page).toContain(COLORS.paper.dark)
    expect(page).toContain('cle-langue')
  })
})

/** Charge public/sw.js avec un faux navigateur ; renvoie la réponse donnée à une requête (undefined : non interceptée). */
function worker(fetchMock) {
  const handlers = {}
  const self = { location: { origin: 'https://site.test' }, addEventListener: (name, fn) => (handlers[name] = fn) }
  const caches = { match: async (key) => `cache:${key}` }
  const code = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8')
  new Function('self', 'caches', 'fetch', code)(self, caches, fetchMock)
  return (path, mode = 'navigate') => {
    let answer
    handlers.fetch({ request: { url: new URL(path, 'https://site.test').href, mode }, respondWith: (value) => (answer = value) })
    return answer
  }
}

describe('service worker', () => {
  const offline = () => Promise.reject(new TypeError('réseau'))

  it('sans réseau, une page mène à la page hors ligne', async () => {
    expect(await worker(offline)('/charts/flow')).toBe('cache:/offline.html')
  })
  it('avec le réseau, la page vient du serveur', async () => {
    expect(await worker(async () => 'serveur')('/charts/flow')).toBe('serveur')
  })
  it('ne touche ni à l’API, ni à la connexion Google, ni aux autres sites', () => {
    const ask = worker(offline)
    expect(ask('/api/data/portfolio/', 'cors')).toBeUndefined()
    expect(ask('/api/auth/google/callback/?code=x')).toBeUndefined()
    expect(ask('https://accounts.google.com/')).toBeUndefined()
    expect(ask('/assets/index.js', 'cors')).toBeUndefined()
  })
  it('activé en ligne seulement, et jamais bloquant', async () => {
    const register = vi.fn(() => Promise.reject(new Error('refusé')))
    const win = { addEventListener: (_name, fn) => fn() }
    expect(registerServiceWorker({ production: false, navigator: { serviceWorker: { register } }, window: win })).toBe(false)
    expect(registerServiceWorker({ production: true, navigator: {}, window: win })).toBe(false)
    expect(registerServiceWorker({ production: true, navigator: { serviceWorker: { register } }, window: win })).toBe(true)
    expect(register).toHaveBeenCalledExactlyOnceWith('/sw.js')
  })
})
