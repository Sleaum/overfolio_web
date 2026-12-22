import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEMO_IDS, demoProfile, demoStartPath, isChartsPath, startDemo, stopDemo, validDemo } from '../src/lib/demo.js'
import { PREFERENCES } from '../src/lib/preferences.js'

describe('mode démo (lib/demo.js)', () => {
  afterEach(() => {
    stopDemo()
    vi.unstubAllGlobals()
  })

  it('ne garde que les profils connus', () => {
    expect(validDemo('young')).toBe('young')
    expect(validDemo('nobody')).toBe('')
    expect(validDemo(null)).toBe('')
    expect(DEMO_IDS).toEqual(['starter', 'young', 'family', 'picker', 'fire', 'retire'])
  })

  it('Charts seulement passe en démo', () => {
    expect(isChartsPath('/charts')).toBe(true)
    expect(isChartsPath('/charts/strategy')).toBe(true)
    expect(isChartsPath('/chartsx')).toBe(false)
    expect(isChartsPath('/plan')).toBe(false)
    expect(isChartsPath('/googlesheet/demo')).toBe(false)
  })

  it('page de Charts conseillée par le profil, sinon Charts', () => {
    expect(demoStartPath('strategy')).toBe('/charts/strategy')
    expect(demoStartPath('')).toBe('/charts')
    expect(demoStartPath('../owner')).toBe('/charts')
    expect(demoStartPath(undefined)).toBe('/charts')
  })

  it('le choix est gardé par le navigateur, puis effacé en quittant', () => {
    const store = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
    })
    startDemo('picker')
    expect(demoProfile.value).toBe('picker')
    expect(store.get(PREFERENCES.demo)).toBe('picker')
    startDemo('nobody') // profil inconnu : pas de démo
    expect(demoProfile.value).toBe('')
    expect(store.has(PREFERENCES.demo)).toBe(false)
    startDemo('fire')
    stopDemo()
    expect(demoProfile.value).toBe('')
    expect(store.has(PREFERENCES.demo)).toBe(false)
  })
})
