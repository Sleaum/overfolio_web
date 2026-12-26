import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CONFIG_FILE, withRedirects } from '../scripts/redirects.js'
import { getChart } from '../src/lib/charts/index.js'
import { sitePages } from '../src/lib/pdfExport.js'
import { VISIBILITY_KINDS, VISIBILITY_PATH } from '../src/lib/access.js'
import { LEGACY_CHART_SLUGS, LEGACY_PAGES, legacyChartSlug } from '../src/router/legacyPaths.js'

describe('anciennes adresses', () => {
  it('chaque page mène à une page du site', () => {
    // + les pages de la rubrique Visibility (propriétaire seulement : pas dans le PDF du site)
    const visibility = VISIBILITY_KINDS.map((kind) => `${VISIBILITY_PATH}/${kind}`)
    const pages = new Set([...sitePages(), '/plan/fire', '/plan/estate', '/charts', ...visibility])
    for (const [from, to] of Object.entries(LEGACY_PAGES)) expect(pages, from).toContain(to)
  })

  it('Simulation et Models mènent à la même page, dans Plan', () => {
    expect(LEGACY_PAGES['/simulation']).toBe('/plan/projection')
    expect(LEGACY_PAGES['/simulation/scenarios']).toBe('/plan/projection/scenarios')
    expect(LEGACY_PAGES['/simulation/stress-testing']).toBe('/plan/risk')
    expect(LEGACY_PAGES['/models/target']).toBe('/plan/your-plan')
    expect(LEGACY_PAGES['/models/fire']).toBe('/plan/fire')
    // Une seule redirection : jamais d'une ancienne adresse à une autre
    for (const to of Object.values(LEGACY_PAGES)) expect(LEGACY_PAGES[to]).toBeUndefined()
  })

  it('chaque graphique mène à un graphique qui existe, ou à la page qui l’a remplacé', () => {
    for (const from of Object.keys(LEGACY_CHART_SLUGS)) {
      const path = `/charts/${legacyChartSlug(from)}`
      expect(getChart(legacyChartSlug(from)) ?? LEGACY_PAGES[path], from).toBeTruthy()
    }
  })

  it('la variation mensuelle, retirée de Flow, mène à Performance', () => {
    expect(LEGACY_PAGES['/charts/monthly-change']).toBe('/charts/performance')
    expect(getChart('monthly-change')).toBeNull()
  })

  it('les graphiques de Volatility gardent leur période', () => {
    expect(legacyChartSlug('volatilite-6-mois')).toBe('volatility-6-months')
    expect(legacyChartSlug('volatilite-1-an')).toBe('volatility-1-year')
    expect(legacyChartSlug('volatilite-2-ans')).toBe('volatility-2-years')
    expect(getChart(legacyChartSlug('volatilite-3-mois'))?.slug).toBe('volatility-3-months')
    expect(getChart(legacyChartSlug('volatilite-2-ans'))?.slug).toBe('volatility-24-months')
    expect(legacyChartSlug('inconnu')).toBe('inconnu')
  })

  // nginx/default.conf n'est pas dans le contexte du build Docker du frontend (dossier frontend/ seul) : vérifié en
  // local et en CI, sauté dans l'image
  it.skipIf(!fs.existsSync(CONFIG_FILE))('la configuration nginx a les redirections à jour (sinon : npm run redirects)', () => {
    const text = fs.readFileSync(CONFIG_FILE, 'utf8')
    expect(withRedirects(text)).toBe(text)
  })
})
