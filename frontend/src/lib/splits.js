// Divisions et regroupements de titres : 10 parts à 100 € deviennent 100 parts à 10 €. Ce n'est ni un achat, ni une chute
// du prix. Reconnus à deux signes ensemble, d'un relevé au suivant : la quantité est multipliée (ou divisée) par un
// nombre entier, et le prix unitaire divisé (ou multiplié) par le même, au mouvement du marché près. Un vrai achat laisse
// le prix où il est : il reste un achat. Utilisé par Performance (positionFlows de lib/returns.js), Volatility et Snapshot
// (priceChanges de lib/charts/volatility.js, dayBreakdown de lib/snapshot.js) et les corrélations. Fonctions pures,
// testées dans tests/splits.test.js.

/** Arrondi toléré sur la quantité (parts fractionnées), et mouvement du prix admis entre les deux relevés. */
const QUANTITY_TOLERANCE = 0.001
const PRICE_MOVE = 1.2

/**
 * Nombre de nouvelles parts pour une ancienne entre deux relevés `a` et `b` d'une ligne ({ quantity, amount }) : 10 pour
 * une division par 10, 0.1 pour un regroupement de 10 en 1, 1 sinon.
 */
export function splitRatio(a, b) {
  if (!(a?.quantity > 0 && b?.quantity > 0 && a.amount > 0 && b.amount > 0)) return 1
  const times = b.quantity / a.quantity
  const ratio = times >= 1 ? Math.round(times) : 1 / Math.round(1 / times)
  if (ratio === 1 || Math.abs(times / ratio - 1) > QUANTITY_TOLERANCE) return 1
  const move = ((b.amount / b.quantity) * ratio) / (a.amount / a.quantity)
  return move < PRICE_MOVE && move > 1 / PRICE_MOVE ? ratio : 1
}

/**
 * Prix d'une ligne ramenés aux parts d'aujourd'hui. `points` : [{ iso, price, quantity }] du plus ancien au plus récent,
 * le dernier avec sa quantité ; `quantity` null quand seul le prix est connu (prix gardés chaque jour) : il est alors
 * d'avant ou d'après la division selon le relevé dont il est le plus proche. Renvoie [[iso, prix]].
 */
export function adjustForSplits(points) {
  const out = new Array(points.length)
  const known = (point) => ({ quantity: point.quantity, amount: point.price * point.quantity })
  let after = null // relevé suivant avec une quantité
  let factor = 1 // parts d'aujourd'hui pour une part de `after`
  let between = [] // prix seuls entre deux relevés
  const far = (price, point) => Math.abs(Math.log(price / point.price))
  const place = (before, previous) => {
    for (const i of between) out[i] = before && far(points[i].price, before) < far(points[i].price, after) ? previous : factor
    between = []
  }
  for (let i = points.length - 1; i >= 0; i -= 1) {
    if (points[i].quantity === null) {
      between.push(i)
      continue
    }
    const previous = after ? factor * splitRatio(known(points[i]), known(after)) : 1
    if (after) place(points[i], previous)
    after = points[i]
    factor = previous
    out[i] = factor
  }
  place(null, factor)
  return points.map(({ iso, price }, i) => [iso, price / out[i]])
}
