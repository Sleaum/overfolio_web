// Service worker (public/sw.js) : page « hors ligne » du site installé sur téléphone. En ligne seulement (HTTPS) : en
// développement, il gênerait le rechargement de Vite. Un échec est sans conséquence, le site marche sans lui.

/** Active public/sw.js après le chargement de la page. `env` : pour les tests ({ production, navigator, window }). */
export function registerServiceWorker(env = {}) {
  const production = env.production ?? import.meta.env.PROD
  const nav = env.navigator ?? (typeof navigator !== 'undefined' ? navigator : undefined)
  const win = env.window ?? (typeof window !== 'undefined' ? window : undefined)
  if (!production || !win || !nav?.serviceWorker) return false
  win.addEventListener('load', () => {
    nav.serviceWorker.register('/sw.js').catch(() => {})
  })
  return true
}
