// Cascade « d'où vient la variation » (components/MonthBridge.vue) : la place des barres. Fonction pure, testée dans
// tests/monthBridge.test.js.

/**
 * Position d'une barre de la cascade sur une échelle commune à toutes (0 compris) : { left, width } en % de la largeur.
 * Une barre non nulle garde au moins 0,5 % pour rester visible.
 */
export function bridgeBars(steps) {
  const ends = steps.flatMap((step) => [step.from, step.to])
  const low = Math.min(0, ...ends)
  const high = Math.max(0, ...ends)
  const span = high - low || 1
  return steps.map((step) => {
    const left = ((Math.min(step.from, step.to) - low) / span) * 100
    const width = (Math.abs(step.to - step.from) / span) * 100
    return { ...step, left, width: step.amount ? Math.max(width, 0.5) : 0, zero: ((0 - low) / span) * 100 }
  })
}
