import { describe, expect, it } from 'vitest'
import { freedomMonths } from '../src/lib/freedomMonths.js'

describe('mois de liberté gagnés', () => {
  it('hausse du patrimoine financier en mois de dépenses, dont le gain', () => {
    expect(freedomMonths({ growth: 30000, gain: 12000, expenses: 36000 })).toEqual({ months: 10, fromGain: 4 })
    expect(freedomMonths({ growth: 30000, expenses: 36000 })).toEqual({ months: 10, fromGain: null })
    expect(freedomMonths({ growth: 5000, gain: -2000, expenses: 36000 }).fromGain).toBe(0)
  })

  it('sans dépenses ou sans hausse : rien', () => {
    expect(freedomMonths({ growth: 30000, gain: 1000, expenses: 0 })).toBeNull()
    expect(freedomMonths({ growth: -1000, gain: 1000, expenses: 36000 })).toBeNull()
  })
})
