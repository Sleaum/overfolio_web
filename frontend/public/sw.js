// Service worker d'Overfolio : montre une page « hors ligne » quand le réseau manque, et rien d'autre.
// Il ne garde que cette page et le logo : jamais une page du site, ni une réponse de l'API (données du patrimoine).
// Tout passe par le réseau comme sans lui ; seule l'ouverture d'une page qui échoue mène à offline.html.
// Changer offline.html ou le logo : augmenter le numéro de CACHE pour que les téléphones relisent les deux fichiers.

const CACHE = 'overfolio-offline-1'
const OFFLINE = '/offline.html'
const FILES = [OFFLINE, '/logo.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const { origin, pathname } = new URL(request.url)
  if (origin !== self.location.origin) return
  // Ouverture d'une page du site. /api/ (connexion Google comprise) et /admin/ ne passent jamais par ici.
  if (request.mode === 'navigate' && !pathname.startsWith('/api/') && !pathname.startsWith('/admin/')) {
    event.respondWith(fetch(request).catch(async () => (await caches.match(OFFLINE)) ?? Response.error()))
    return
  }
  // Logo de la page hors ligne
  if (pathname === '/logo.svg') {
    event.respondWith(fetch(request).catch(async () => (await caches.match(pathname)) ?? Response.error()))
  }
})
