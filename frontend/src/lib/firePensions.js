// Your plan, carte Retraite, « Ce que tu toucherais au total » (components/plan/PensionCurves.vue) : d'après les estimations
// d'info-retraite.fr (un montant net par mois pour chaque âge de départ), ce que tu toucherais au total, mois après
// mois, pour chaque âge de départ ; et ce que deviendraient ces sommes si tu les plaçais au fur et à mesure, à un
// rendement réglable. Montants en valeur d'aujourd'hui (les estimations le sont) : le rendement se compte au-delà de
// l'inflation. Fonctions pures, testées dans tests/firePensions.test.js.

/** Rendement des sommes placées (% par an) et âge de fin, quand rien n'est réglé. */
export const PENSION_DEFAULTS = { yield: 3, horizon: 90 }

/** Mois « AAAA-MM » décalé de `delta` mois. */
export function shiftMonth(key, delta) {
  const [year, month] = key.split('-').map(Number)
  const index = year * 12 + month - 1 + delta
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/** { "64": 1500, … } -> [{ age, monthly }] des montants positifs, du plus jeune au plus âgé. */
export function pensionRows(pensions) {
  return Object.entries(pensions ?? {})
    .map(([age, monthly]) => ({ age: Number(age), monthly }))
    .filter((row) => Number.isInteger(row.age) && row.monthly > 0)
    .sort((a, b) => a.age - b.age)
}

/**
 * Courbes, mois par mois, du premier départ (`start`, AAAA-MM, à l'âge du plus jeune départ) jusqu'à l'âge `horizon` :
 * pour chaque âge de départ, le total touché (cumul des pensions) et le total placé (chaque pension placée à la fin
 * de son mois, au rendement `yieldRate` en % par an). Avant son départ, une courbe vaut null.
 * Renvoie null sans montant ; sinon { months: ['AAAA-MM'…], firstAge, curves: [{ age, monthly, start, total,
 * invested }], summary: [{ age, monthly, start, total, invested, catchUp, catchUpInvested }] } ; `catchUp` : l'âge
 * (avec sa fraction) où ce départ a touché autant que le plus jeune, null s'il ne le rattrape pas avant `horizon`.
 */
export function pensionCurves({ pensions, start, horizon = PENSION_DEFAULTS.horizon, yieldRate = PENSION_DEFAULTS.yield }) {
  const rows = pensionRows(pensions)
  if (!rows.length || !start) return null
  const firstAge = rows[0].age
  const length = Math.max(1, (horizon - firstAge) * 12)
  const months = Array.from({ length: length + 1 }, (_, i) => shiftMonth(start, i))
  const r = (1 + yieldRate / 100) ** (1 / 12) - 1
  const curves = rows.map(({ age, monthly }) => {
    const from = (age - firstAge) * 12
    const total = []
    const invested = []
    let sum = 0
    let value = 0
    for (let i = 0; i <= length; i += 1) {
      if (i < from) {
        total.push(null)
        invested.push(null)
        continue
      }
      // Le mois du départ, rien n'est encore touché ; la pension arrive à la fin de chaque mois
      if (i > from) {
        sum += monthly
        value = value * (1 + r) + monthly
      }
      total.push(sum)
      invested.push(value)
    }
    return { age, monthly, start: months[Math.min(from, length)], total, invested }
  })
  const first = curves[0]
  const catchUp = (curve, key) => {
    if (curve === first) return null
    const from = (curve.age - firstAge) * 12
    for (let i = from + 1; i <= length; i += 1) if (curve[key][i] >= first[key][i]) return firstAge + i / 12
    return null
  }
  return {
    months,
    firstAge,
    curves,
    summary: curves.map((curve) => ({
      age: curve.age,
      monthly: curve.monthly,
      start: curve.start,
      total: curve.total[length] ?? 0,
      invested: curve.invested[length] ?? 0,
      catchUp: catchUp(curve, 'total'),
      catchUpInvested: catchUp(curve, 'invested'),
    })),
  }
}
