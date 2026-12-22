// Simulation > Monte Carlo, « Après ton objectif : vivre de ton capital » : la phase de retrait (décumulation).
// Chaque trajectoire va jusqu'à la date de ton objectif comme la simulation du patrimoine (mêmes hypothèses, versements,
// frais, dette), puis tu vis de tes placements (les types d'actifs où vont tes versements, colonne « Placer » :
// pas ta résidence) pendant `years` ans, sans plus rien verser. Trois façons de retirer, sur les mêmes tirages :
// - fixed : la première année, `rate` × ton capital ; ensuite le même montant, relevé de l'inflation (règle des 4 %) ;
// - percent : chaque année, `rate` × ton capital de début d'année : jamais à zéro, mais un revenu qui varie ;
// - guardrails (garde-fous) : comme fixed, mais si le retrait dépasse 120 % du taux de départ (rapporté au capital du
//   moment), il baisse de 10 % ; s'il tombe sous 80 %, il monte de 10 %.
// Résultats en monnaie d'aujourd'hui (déflatés de l'inflation depuis aujourd'hui). safeWithdrawalRate cherche le taux
// de départ du retrait fixe qui tient dans 95 % des cas. Fonctions pures, testées dans tests/withdrawals.test.js.

import { PERCENTILES, TABLE_SIZE, quantile, randomGenerator, shockTable, takeShortfall } from './simulation.js'

export const STRATEGIES = ['fixed', 'percent', 'guardrails']
/** Garde-fous : seuils (en part du taux de départ) et ajustement du retrait. */
export const GUARDRAILS = { upper: 1.2, lower: 0.8, step: 0.1 }
/** Réglages proposés : taux de retrait (%), durée (années), stratégie montrée. */
export const WITHDRAWAL_DEFAULTS = { rate: 4, years: 30, strategy: 'fixed' }
/** Trajectoires tirées pour la phase de retrait, et part qui doit tenir pour le taux « sûr ». */
export const WITHDRAWAL_RUNS = 2000
export const SAFE_SUCCESS = 0.95
/** Années du début de la retraite regardées pour le risque de séquence. */
export const SEQUENCE_YEARS = 5

const sortedOf = (list) => Float64Array.from(list).sort()

/**
 * `params` : paramètres de simulate() (monteCarloParams), accumulation pendant params.years ans ; `retirement` :
 * { rate: taux de retrait (0.04), years, strategies (STRATEGIES par défaut) }.
 * Renvoie { start: [p10..p90] capital placé à l'objectif (monnaie d'aujourd'hui), strategies: { clé: { success,
 *   incomeMedian, incomeLow, finalMedian, finalLow, fan: [[p10..p90] par année de retraite] } }, sequence: { worst,
 *   rest } (part des trajectoires du retrait fixe qui tiennent quand les SEQUENCE_YEARS premières années sont parmi
 *   les 20 % pires, et sinon), runs }. Revenus : annuels, en monnaie d'aujourd'hui ; incomeLow : l'année la plus
 *   maigre, dans les 10 % de cas les moins bons.
 */
export function simulateWithdrawals(params, retirement) {
  const { assets, debt = 0, debtPayment = 0, contribution = 0, contributionGrowth = 0, indexation = 0, fees = 0, inflation = 0 } = params
  const monthlyIndex = (1 + indexation) ** (1 / 12)
  const strategies = retirement.strategies ?? STRATEGIES
  const rate = Math.max(0, retirement.rate)
  const accumulation = Math.max(0, Math.round(params.years * 12))
  const retireMonths = Math.max(12, Math.round(retirement.years * 12))
  const runs = params.runs ?? WITHDRAWAL_RUNS
  // Une suite de tirages par trajectoire : son accumulation ne change pas avec la durée de la retraite
  const seed = params.seed ?? 42
  let random = randomGenerator(seed)
  const shocks = shockTable(params.fatTails !== false)
  const draw = () => shocks[(random() * TABLE_SIZE) | 0]

  const n = assets.length
  const drift = assets.map((asset) => {
    const s = asset.sigma / Math.sqrt(12)
    return Math.log(1 + asset.mu) / 12 - (s * s) / 2
  })
  const vol = assets.map((asset) => asset.sigma / Math.sqrt(12))
  const rho = assets.map((asset) => Math.max(-1, Math.min(1, asset.rho ?? 0)))
  const idio = rho.map((r) => Math.sqrt(1 - r * r))
  const monthlyFee = fees / 12
  const placed = assets.map((asset) => Boolean(asset.invest))
  const investTotal = assets.reduce((sum, asset) => sum + (asset.invest ? asset.amount : 0), 0)
  const placedCount = placed.filter(Boolean).length
  const split = assets.map((asset) => (asset.invest ? (investTotal > 0 ? asset.amount / investTotal : 1 / Math.max(1, placedCount)) : 0))
  const deflator = (month) => (1 + inflation) ** (month / 12)
  const years = retireMonths / 12

  // Résultats par stratégie, une case par trajectoire
  const out = Object.fromEntries(
    strategies.map((key) => [
      key,
      { ok: new Uint8Array(runs), income: new Float64Array(runs), low: new Float64Array(runs), final: new Float64Array(runs), fan: Array.from({ length: Math.ceil(years) }, () => new Float64Array(runs)) },
    ]),
  )
  const startCapital = new Float64Array(runs)
  const sequence = new Float64Array(runs) // rendement des premières années de retraite (sans retraits)

  const values = new Float64Array(n)
  const growth = new Float64Array(n)
  const state = Object.fromEntries(strategies.map((key) => [key, new Float64Array(n)]))

  for (let r = 0; r < runs; r++) {
    random = randomGenerator(seed + r * 7919)
    // 1. Jusqu'à l'objectif : comme simulate()
    for (let i = 0; i < n; i++) values[i] = assets[i].amount
    let remainingDebt = debt
    let payment = contribution
    for (let m = 1; m <= accumulation; m++) {
      const market = draw()
      payment *= monthlyIndex
      let missing = 0
      for (let i = 0; i < n; i++) {
        let v = values[i] * Math.exp(drift[i] + vol[i] * (rho[i] * market + idio[i] * draw()))
        if (assets[i].fees) v *= 1 - monthlyFee
        v += payment * split[i]
        if (v < 0) missing -= v
        values[i] = Math.max(0, v)
      }
      if (missing > 0) takeShortfall(values, placed, missing)
      remainingDebt = Math.max(0, remainingDebt - debtPayment)
      if (m % 12 === 0) payment *= 1 + contributionGrowth
    }

    // 2. Retraite : le capital placé, et le même marché pour chaque stratégie
    let capital = 0
    for (let i = 0; i < n; i++) if (placed[i]) capital += values[i]
    startCapital[r] = capital / deflator(accumulation)
    const weights = values.map((v, i) => (placed[i] && capital > 0 ? v / capital : 0))
    const live = {}
    for (const key of strategies) {
      state[key].set(values)
      live[key] = { yearly: key === 'percent' ? 0 : rate * capital, failed: capital <= 0, withdrawn: 0, total: 0, low: Infinity }
    }
    let seq = 1
    for (let m = 1; m <= retireMonths; m++) {
      const month = accumulation + m
      const market = draw()
      for (let i = 0; i < n; i++) growth[i] = Math.exp(drift[i] + vol[i] * (rho[i] * market + idio[i] * draw())) * (assets[i].fees ? 1 - monthlyFee : 1)
      if (m <= SEQUENCE_YEARS * 12) seq *= weights.reduce((sum, w, i) => sum + w * growth[i], 0)
      const newYear = (m - 1) % 12 === 0
      for (const key of strategies) {
        const v = state[key]
        const s = live[key]
        let total = 0
        for (let i = 0; i < n; i++) {
          v[i] *= growth[i]
          if (placed[i]) total += v[i]
        }
        // Retrait de l'année, décidé en janvier de chaque année de retraite
        if (newYear) {
          if (key === 'percent') s.yearly = rate * total
          else if (m > 1) {
            s.yearly *= 1 + inflation
            if (key === 'guardrails' && total > 0) {
              const current = s.yearly / total
              if (current > rate * GUARDRAILS.upper) s.yearly *= 1 - GUARDRAILS.step
              else if (current < rate * GUARDRAILS.lower) s.yearly *= 1 + GUARDRAILS.step
            }
          }
        }
        const want = s.yearly / 12
        const taken = Math.min(want, total)
        if (total > 0 && taken > 0) for (let i = 0; i < n; i++) if (placed[i]) v[i] -= (taken * v[i]) / total
        if (taken < want - 1e-9) s.failed = true
        s.withdrawn += taken
        if (m % 12 === 0) {
          const real = s.withdrawn / deflator(month - 6) // revenu de l'année, en monnaie d'aujourd'hui (milieu d'année)
          s.total += real
          s.low = Math.min(s.low, real)
          s.withdrawn = 0
          let left = 0
          for (let i = 0; i < n; i++) if (placed[i]) left += v[i]
          out[key].fan[m / 12 - 1][r] = left / deflator(month)
        }
      }
    }
    sequence[r] = seq
    for (const key of strategies) {
      const s = live[key]
      let left = 0
      for (let i = 0; i < n; i++) if (placed[i]) left += state[key][i]
      out[key].ok[r] = s.failed ? 0 : 1
      out[key].income[r] = s.total / years
      out[key].low[r] = Number.isFinite(s.low) ? s.low : 0
      out[key].final[r] = left / deflator(accumulation + retireMonths)
    }
  }

  // Risque de séquence (retrait fixe) : les 20 % de trajectoires aux pires premières années, et les autres
  let seqResult = null
  const fixed = out.fixed
  if (fixed) {
    const order = Array.from({ length: runs }, (_, r) => r).sort((a, b) => sequence[a] - sequence[b])
    const cut = Math.max(1, Math.floor(runs * 0.2))
    const share = (list) => list.reduce((sum, r) => sum + fixed.ok[r], 0) / Math.max(1, list.length)
    seqResult = { worst: share(order.slice(0, cut)), rest: share(order.slice(cut)) }
  }

  const sortedStart = sortedOf(startCapital)
  return {
    start: PERCENTILES.map((p) => quantile(sortedStart, p)),
    strategies: Object.fromEntries(
      strategies.map((key) => {
        const o = out[key]
        const income = sortedOf(o.income)
        const low = sortedOf(o.low)
        const final = sortedOf(o.final)
        return [
          key,
          {
            success: o.ok.reduce((sum, x) => sum + x, 0) / runs,
            incomeMedian: quantile(income, 0.5),
            incomeLow: quantile(low, 0.1),
            finalMedian: quantile(final, 0.5),
            finalLow: quantile(final, 0.1),
            fan: o.fan.map((list) => {
              const sorted = sortedOf(list)
              return PERCENTILES.map((p) => quantile(sorted, p))
            }),
          },
        ]
      }),
    ),
    sequence: seqResult,
    runs,
  }
}

/**
 * Taux de départ du retrait fixe qui tient `years` ans dans `target` des cas (0.95), cherché entre 0,5 % et 12 %, au
 * dixième de point près. null si même 0,5 % ne tient pas. Mêmes tirages à chaque essai (même graine).
 */
export function safeWithdrawalRate(params, { years, target = SAFE_SUCCESS, runs = 1000 }) {
  const success = (rate) => simulateWithdrawals({ ...params, runs }, { rate, years, strategies: ['fixed'] }).strategies.fixed.success
  let low = 0.005
  let high = 0.12
  if (success(low) < target) return null
  if (success(high) >= target) return high
  for (let k = 0; k < 10; k++) {
    const mid = (low + high) / 2
    if (success(mid) >= target) low = mid
    else high = mid
  }
  return Math.floor(low * 1000) / 1000
}
