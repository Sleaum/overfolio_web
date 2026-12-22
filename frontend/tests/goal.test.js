import { describe, expect, it } from 'vitest'
import { cleanGoal, goalFor, mergeGoal } from '../src/lib/goal.js'

describe('cleanGoal', () => {
  it('garde les valeurs valables, efface avec {} ou null', () => {
    expect(cleanGoal({ amount: 500000, date: '2040-01-01', monthly: 800, rate: 5, currency: 'eur' })).toEqual({
      amount: 500000,
      date: '2040-01-01',
      monthly: 800,
      rate: 5,
      currency: 'EUR',
    })
    const plan = { inflation: 2.5, withdrawalRate: 3.5, start: 1000, source: 'model:sixtyForty', solve: 'date' }
    expect(cleanGoal(plan)).toEqual(plan)
    expect(cleanGoal(null)).toEqual({})
    expect(cleanGoal({ amount: null })).toEqual({})
  })

  it('refuse un objectif non valable', () => {
    for (const raw of [[], { amount: -1 }, { amount: '1' }, { rate: 80 }, { date: '01/01/2040' }, { inflation: 40 }, { withdrawalRate: 0 }, { source: 'autre' }, { solve: 'rate' }]) expect(cleanGoal(raw)).toBeNull()
  })
})

describe('goalFor', () => {
  it('montant et versement seulement dans la devise où ils ont été gardés', () => {
    const goal = { amount: 500000, date: '2040-01-01', monthly: 800, rate: 5, currency: 'EUR' }
    expect(goalFor(goal, 'EUR')).toEqual({ amount: 500000, iso: '2040-01-01', monthly: 800, rate: 5, start: null })
    expect(goalFor(goal, 'THB')).toEqual({ amount: null, iso: '2040-01-01', monthly: null, rate: 5, start: null })
    expect(goalFor({}, 'EUR')).toEqual({ amount: null, iso: null, monthly: null, rate: null, start: null })
  })
})

describe('mergeGoal', () => {
  const goal = { amount: 500000, monthly: 800, date: '2040-01-01', rate: 5, currency: 'EUR' }

  it('change une valeur, en retire une autre', () => {
    expect(mergeGoal(goal, { monthly: 900, rate: null }, 'EUR')).toEqual({ amount: 500000, monthly: 900, date: '2040-01-01', currency: 'EUR' })
  })

  it('ne mélange pas les devises : un montant dans une autre devise retire les autres', () => {
    expect(mergeGoal(goal, { monthly: 900 }, 'USD')).toEqual({ monthly: 900, date: '2040-01-01', rate: 5, currency: 'USD' })
    expect(mergeGoal(goal, { inflation: 3 }, 'USD')).toEqual({ ...goal, inflation: 3 })
  })
})
