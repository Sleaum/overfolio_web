import { describe, expect, it } from 'vitest'
import { cleanGoal, goalFor, proposedGoal } from '../src/lib/goal.js'

describe('cleanGoal', () => {
  it('garde les valeurs valables, efface avec {} ou null', () => {
    expect(cleanGoal({ amount: 500000, date: '2040-01-01', monthly: 800, rate: 5, currency: 'eur' })).toEqual({
      amount: 500000,
      date: '2040-01-01',
      monthly: 800,
      rate: 5,
      currency: 'EUR',
    })
    expect(cleanGoal(null)).toEqual({})
    expect(cleanGoal({ amount: null })).toEqual({})
  })

  it('refuse un objectif non valable', () => {
    for (const raw of [[], { amount: -1 }, { amount: '1' }, { rate: 80 }, { date: '01/01/2040' }]) expect(cleanGoal(raw)).toBeNull()
  })
})

describe('goalFor', () => {
  it('montant et versement seulement dans la devise où ils ont été gardés', () => {
    const goal = { amount: 500000, date: '2040-01-01', monthly: 800, rate: 5, currency: 'EUR' }
    expect(goalFor(goal, 'EUR')).toEqual({ amount: 500000, iso: '2040-01-01', monthly: 800, rate: 5 })
    expect(goalFor(goal, 'THB')).toEqual({ amount: null, iso: '2040-01-01', monthly: null, rate: 5 })
    expect(goalFor({}, 'EUR')).toEqual({ amount: null, iso: null, monthly: null, rate: null })
  })
})

describe('proposedGoal', () => {
  const base = { currency: 'EUR', start: 100000, from: '2026-12-18', fallbackDate: '2041-12-18' }

  it('ton objectif d’abord', () => {
    const proposed = proposedGoal({ ...base, goal: { amount: 500000, date: '2040-01-01', monthly: 800 }, historyGoal: { amount: 300000, iso: '2035-01-01' }, average: 1200 })
    expect(proposed).toMatchObject({ goalAmount: 500000, goalDate: '2040-01-01', contribution: 800, source: { goal: 'profile', contribution: 'profile' } })
  })

  it('sinon la ligne d’objectif de history et la moyenne de inout', () => {
    const proposed = proposedGoal({ ...base, goal: {}, historyGoal: { amount: 300000, iso: '2035-01-01' }, average: 1200 })
    expect(proposed).toMatchObject({ goalAmount: 300000, goalDate: '2035-01-01', contribution: 1200, source: { goal: 'history', contribution: 'inout' } })
  })

  it('sinon le double du départ dans 15 ans ; une date d’objectif passée n’est pas reprise', () => {
    const proposed = proposedGoal({ ...base, goal: { date: '2020-01-01' }, historyGoal: null, average: null })
    expect(proposed).toMatchObject({ goalAmount: 200000, goalDate: '2041-12-18', contribution: 0, source: { goal: 'default', contribution: 'manual' } })
  })
})
