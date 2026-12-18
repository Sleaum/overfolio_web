// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AssetRing from '../src/components/AssetRing.vue'
import { i18n } from '../src/i18n/index.js'
import { collectDropped } from '../src/lib/aggregate.js'
import { ringLegend } from '../src/lib/charts/assetDonut.js'
import { assetRing, buildSnapshot } from '../src/lib/snapshot.js'
import { portfolioCleanTable } from './fixtures/index.js'

// Fixture portfolio : 303 000 d'actifs, 162 000 de dettes ; en net, depreciating (8 000 - 12 000) est écarté.

describe('anneau commun à Snapshot, Classic et Target', () => {
  it('Classic reçoit exactement l’anneau de Snapshot, en brut comme en net', () => {
    for (const mode of ['gross', 'net']) {
      const snapshot = buildSnapshot(portfolioCleanTable(), null, '2000-01-01', mode)
      const ring = assetRing(portfolioCleanTable(), mode)
      expect(ring.total, mode).toBe(snapshot.total)
      expect(ring.parts, mode).toEqual(snapshot.parts)
      expect(ring.details, mode).toEqual(snapshot.details)
      expect(ring.legend, mode).toEqual(snapshot.legend)
    }
  })

  it('en net, écarte un type négatif et le relève pour la note', () => {
    const [ring, dropped] = collectDropped(() => assetRing(portfolioCleanTable(), 'net'))
    expect(ring.parts.map((part) => part.name)).not.toContain('Depreciating')
    expect(dropped).toEqual(['depreciating'])
  })

  it('ne dessine rien sans table, sans colonnes ou sans montant positif', () => {
    expect(assetRing(null)).toBeNull()
    expect(assetRing({ columns: ['Asset'], rows: [['stock']] })).toBeNull()
    expect(assetRing({ columns: ['Asset', 'Assets Master Currency'], rows: [['fiat', -10]] }, 'gross')).toBeNull()
  })

  it('range la liste du plus gros au plus petit, montant et part écrits', () => {
    const legend = ringLegend([
      { name: 'Fiat', value: 1000, share: 0.25, color: 'a', slot: 0 },
      { name: 'Public equity', value: 3000, share: 0.75, color: 'b', slot: 1 },
    ])
    expect(legend.map((item) => item.name)).toEqual(['Public equity', 'Fiat'])
    expect(legend[0].share).toMatch(/^75\s%$/)
    expect(legend[0].amount).toMatch(/3\s?000/)
  })
})

describe('composant AssetRing', () => {
  const parts = [
    { name: 'Fiat', value: 1000, share: 0.25, color: 'a', slot: 0 },
    { name: 'Public equity', value: 3000, share: 0.75, color: 'b', slot: 1 },
  ]
  const render = (props) => mount(AssetRing, { props: { parts, total: 4000, caption: 'Aujourd’hui', chart: false, ...props }, global: { plugins: [i18n] } })

  it('liste les parts du plus gros au plus petit', () => {
    const items = render().findAll('[data-testid="asset-ring-list"] li')
    expect(items.map((item) => item.text())).toEqual([expect.stringContaining('Public equity'), expect.stringContaining('Fiat')])
  })

  it('sans liste (Target), ne montre que l’anneau', () => {
    expect(render({ list: false }).find('[data-testid="asset-ring-list"]').exists()).toBe(false)
  })
})
