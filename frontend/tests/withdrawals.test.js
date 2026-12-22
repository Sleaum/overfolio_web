import { describe, expect, it } from 'vitest'
import { STRATEGIES, safeWithdrawalRate, simulateWithdrawals } from '../src/lib/withdrawals.js'

// Sans hasard : un seul actif placé, rendement et volatilité nuls, retraite tout de suite
const flat = (extra = {}) => ({
  assets: [{ name: 'fiat', amount: 100000, mu: 0, sigma: 0, rho: 0, invest: true, fees: false }],
  years: 0,
  runs: 20,
  seed: 1,
  inflation: 0,
  ...extra,
})

describe('phase de retrait sans hasard', () => {
  it('retrait fixe : 3 % pendant 30 ans tient, 4 % ne tient pas', () => {
    const three = simulateWithdrawals(flat(), { rate: 0.03, years: 30 }).strategies.fixed
    expect(three.success).toBe(1)
    expect(three.incomeMedian).toBeCloseTo(3000, 6)
    expect(three.finalMedian).toBeCloseTo(10000, 4)
    const four = simulateWithdrawals(flat(), { rate: 0.04, years: 30 }).strategies.fixed
    expect(four.success).toBe(0)
    expect(four.finalMedian).toBe(0)
    expect(four.incomeLow).toBe(0) // les dernières années, plus rien
  })

  it('pourcentage du capital : jamais à zéro, revenu qui baisse ; garde-fous : tiennent mieux que le fixe', () => {
    const { strategies } = simulateWithdrawals(flat(), { rate: 0.04, years: 30 })
    expect(Object.keys(strategies)).toEqual(STRATEGIES)
    expect(strategies.percent.success).toBe(1)
    expect(strategies.percent.finalMedian).toBeCloseTo(100000 * 0.96 ** 30, 0)
    expect(strategies.percent.incomeLow).toBeLessThan(4000)
    expect(strategies.guardrails.success).toBe(1)
    expect(strategies.guardrails.incomeLow).toBeLessThan(4000)
  })

  it('inflation : revenus en monnaie d’aujourd’hui, le retrait fixe suit l’inflation', () => {
    const { fixed } = simulateWithdrawals(flat({ inflation: 0.02 }), { rate: 0.03, years: 10 }).strategies
    expect(fixed.incomeMedian).toBeCloseTo(3000 / 1.02 ** 0.5, 4)
    expect(fixed.fan).toHaveLength(10)
  })

  it('accumulation d’abord : versements jusqu’à l’objectif, puis retraits sur le seul capital placé', () => {
    const params = flat({
      assets: [
        { name: 'fiat', amount: 100000, mu: 0, sigma: 0, rho: 0, invest: true, fees: false },
        { name: 'real estate', amount: 300000, mu: 0, sigma: 0, rho: 0, invest: false, fees: false },
      ],
      years: 2,
      contribution: 1000,
    })
    const result = simulateWithdrawals(params, { rate: 0.04, years: 30 })
    expect(result.start[2]).toBeCloseTo(124000, 4) // la maison n'est pas du capital à retirer
    expect(result.strategies.fixed.incomeMedian).toBeGreaterThan(0)
  })

  it('retraits avant l’objectif : un livret vidé ne réduit pas les retraits', () => {
    const placement = (amount, mu) => ({ name: 'fiat', amount, mu, sigma: 0, rho: 0, invest: true, fees: false })
    const start = (months) =>
      simulateWithdrawals(flat({ assets: [placement(1000, -0.5), placement(3000, 0)], years: months / 12, contribution: -100 }), { rate: 0.04, years: 1 }).start[2]
    expect(start(25) - start(26)).toBeCloseTo(100, 6)
  })

  it('taux sûr : le retrait fixe qui tient 30 ans sans rendement est 1/30', () => {
    expect(safeWithdrawalRate(flat(), { years: 30, runs: 20 })).toBe(0.033)
  })
})

describe('phase de retrait avec hasard', () => {
  const random = {
    assets: [
      { name: 'public equity', amount: 300000, mu: 0.07, sigma: 0.16, rho: 0.95, invest: true, fees: true },
      { name: 'fiat', amount: 50000, mu: 0.02, sigma: 0.005, rho: 0, invest: true, fees: false },
    ],
    years: 1,
    runs: 400,
    seed: 7,
    inflation: 0.02,
    fees: 0.003,
  }

  it('reproductible, centiles dans l’ordre, risque de séquence', () => {
    const a = simulateWithdrawals(random, { rate: 0.04, years: 30 })
    const b = simulateWithdrawals(random, { rate: 0.04, years: 30 })
    expect(a).toEqual(b)
    const fan = a.strategies.fixed.fan[10]
    expect([...fan].sort((x, y) => x - y)).toEqual(fan)
    expect(a.sequence.worst).toBeLessThan(a.sequence.rest)
    expect(a.strategies.percent.success).toBe(1)
    // La durée de la retraite ne change pas le capital de départ
    expect(simulateWithdrawals(random, { rate: 0.04, years: 50 }).start).toEqual(a.start)
    const safe = safeWithdrawalRate(random, { years: 30, runs: 200 })
    expect(safe).toBeGreaterThan(0.01)
    expect(safe).toBeLessThan(0.06)
  })
})
