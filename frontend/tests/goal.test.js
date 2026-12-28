import { describe, expect, it } from 'vitest'
import { cleanGoal, goalFor, mergeGoal } from '../src/lib/goal.js'

describe('cleanGoal', () => {
  it('garde les valeurs valables, efface avec {} ou null', () => {
    const plan = { monthly: 800, rate: 5, inflation: 2.5, withdrawalRate: 3.5, start: 1000, source: 'model:sixtyForty' }
    expect(cleanGoal({ ...plan, currency: 'eur' })).toEqual({ ...plan, currency: 'EUR' })
    expect(cleanGoal(null)).toEqual({})
    expect(cleanGoal({ monthly: null })).toEqual({})
  })

  it('oublie le montant visé, la date et le champ calculé d’autrefois', () => {
    expect(cleanGoal({ amount: 500000, date: '2040-01-01', solve: 'date', monthly: 800 })).toEqual({ monthly: 800 })
  })

  it('refuse un plan non valable', () => {
    for (const raw of [[], { monthly: '1' }, { start: -1 }, { rate: 80 }, { inflation: 40 }, { withdrawalRate: 0 }, { source: 'autre' }]) expect(cleanGoal(raw)).toBeNull()
  })
})

describe('goalFor', () => {
  it('versement et départ seulement dans la devise où ils ont été gardés', () => {
    const goal = { monthly: 800, start: 1000, currency: 'EUR' }
    expect(goalFor(goal, 'EUR')).toEqual({ monthly: 800, start: 1000 })
    expect(goalFor(goal, 'THB')).toEqual({ monthly: null, start: null })
    expect(goalFor({}, 'EUR')).toEqual({ monthly: null, start: null })
  })
})

describe('mergeGoal', () => {
  const goal = { start: 5000, monthly: 800, rate: 5, currency: 'EUR' }

  it('change une valeur, en retire une autre', () => {
    expect(mergeGoal(goal, { monthly: 900, rate: null }, 'EUR')).toEqual({ start: 5000, monthly: 900, currency: 'EUR' })
  })

  it('ne mélange pas les devises : un montant dans une autre devise retire les autres', () => {
    expect(mergeGoal(goal, { monthly: 900 }, 'USD')).toEqual({ monthly: 900, rate: 5, currency: 'USD' })
    expect(mergeGoal(goal, { inflation: 3 }, 'USD')).toEqual({ ...goal, inflation: 3 })
  })
})
