import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { clearHistory, groupOf, hideStatus, planStatus, recordChange, undoCount, undoLast } from '../src/lib/planHistory.js'

/** Un réglage fictif, comme ceux de lib/profileSetting.js : `ok(valeur)` dit si le serveur l'accepte. */
function setting(field, initial, ok = () => true) {
  const value = ref(initial)
  const set = (after) => {
    const before = value.value
    value.value = after
    const done = Promise.resolve().then(() => {
      if (ok(after)) return true
      value.value = before
      return false
    })
    recordChange({ field, before, after, read: () => value.value, restore: set, done })
    return done
  }
  return { value, set }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  clearHistory()
  vi.useRealTimers()
})

describe('annuler un changement du plan', () => {
  it('remonte un changement à la fois, le dernier d’abord', async () => {
    const goal = setting('goal', { monthly: 500 })
    await goal.set({ monthly: 600 })
    await goal.set({ monthly: 600, inflation: 3 })
    expect(planStatus.value).toEqual({ status: 'saved', group: 'assumptions' })
    expect(undoCount.value).toBe(2)
    expect(await undoLast()).toBe(true)
    expect(goal.value.value).toEqual({ monthly: 600 })
    expect(planStatus.value).toEqual({ status: 'undone', group: 'assumptions' })
    await undoLast()
    expect(goal.value.value).toEqual({ monthly: 500 })
    expect(undoCount.value).toBe(0)
    expect(await undoLast()).toBe(false)
  })

  it('un geste qui change deux réglages s’annule en une fois', async () => {
    const goal = setting('goal', {})
    const fire = setting('fire', { inflation: 3 })
    await Promise.all([goal.set({ inflation: 2 }), fire.set({})])
    expect(undoCount.value).toBe(1)
    await undoLast()
    expect([goal.value.value, fire.value.value]).toEqual([{}, { inflation: 3 }])
  })

  it('un curseur déplacé ne compte qu’une fois ; plus tard, ou une autre valeur, si', async () => {
    const target = setting('model_target', { types: { or: 1 } })
    for (const or of [2, 3, 4]) await target.set({ types: { or } })
    expect(undoCount.value).toBe(1)
    vi.advanceTimersByTime(1500)
    await target.set({ types: { or: 5 } })
    await target.set({ types: { or: 5, etf: 1 } })
    expect(undoCount.value).toBe(3)
    for (let k = 0; k < 3; k += 1) await undoLast()
    expect(target.value.value).toEqual({ types: { or: 1 } })
  })

  it('un changement refusé n’est pas à annuler ; une annulation refusée le reste', async () => {
    let online = false
    const goal = setting('goal', { monthly: 500 }, () => online)
    await goal.set({ monthly: 600 })
    expect(undoCount.value).toBe(0)
    expect(planStatus.value.status).toBe('failed')
    online = true
    await goal.set({ monthly: 700 })
    online = false
    expect(await undoLast()).toBe(false)
    expect(goal.value.value).toEqual({ monthly: 700 })
    expect(undoCount.value).toBe(1)
  })

  it('fermer la barre garde les changements ; relire le profil les oublie', async () => {
    const goal = setting('goal', {})
    await goal.set({ amount: 1000 })
    hideStatus()
    expect(planStatus.value.status).toBe('')
    expect(undoCount.value).toBe(1)
    clearHistory()
    expect(undoCount.value).toBe(0)
  })

  it('dit dans quelle carte de Your plan', () => {
    expect(groupOf('goal', { monthly: 1, currency: 'EUR' }, { solve: 'monthly', currency: 'USD' })).toBe('savings')
    expect(groupOf('fire', {}, { expenses: 1 })).toBe('lifestyle')
    expect(groupOf('fire', {}, { pensions: { 64: 1 } })).toBe('you')
    expect(groupOf('model_target', { types: {} }, { types: { or: 1 } })).toBe('target')
    expect(groupOf('market', {}, { assets: { or: { mu: 1 } } })).toBe('assumptions')
  })
})
