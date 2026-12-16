import { describe, expect, it, vi } from 'vitest'
import { isPortfolioDateStale, localToday } from '../src/lib/portfolioDate.js'

describe('date des positions de l’en-tête', () => {
  it('donne le jour local', () => {
    expect(localToday(new Date(2026, 11, 8, 0, 5))).toBe('2026-12-08')
  })

  it('propose d’actualiser seulement pour une date plus ancienne que le jour', () => {
    expect(isPortfolioDateStale('2026-12-07', '2026-12-08')).toBe(true)
    expect(isPortfolioDateStale('2026-12-08', '2026-12-08')).toBe(false)
    expect(isPortfolioDateStale('2026-12-09', '2026-12-08')).toBe(false)
    expect(isPortfolioDateStale('', '2026-12-08')).toBe(false)
  })
})

describe('Actualiser de l’en-tête', () => {
  it('relit la feuille puis demande aux tables de se recharger', async () => {
    vi.resetModules()
    const syncAll = vi.fn().mockResolvedValue({ tabs: [{ name: 'portfolio', ok: true }, { name: 'budget', ok: false }] })
    vi.doMock('../src/lib/api.js', () => ({
      syncAll,
      getTable: vi.fn().mockRejectedValue(new Error('absente')),
      apiMessage: (code, params, fallback) => fallback || code,
    }))
    const module = await import('../src/lib/portfolioDate.js')
    await module.refreshSheet()
    expect(syncAll).toHaveBeenCalledTimes(1)
    expect(module.dataVersion.value).toBe(1)
    expect(module.refreshError.value).toBe('budget : ') // onglet en échec : signalé, avec sa raison
    expect(module.refreshing.value).toBe(false)
    vi.doUnmock('../src/lib/api.js')
  })
})
