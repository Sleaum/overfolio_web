// Volatility, « Au-dessus ou en dessous de la tendance » (lib/charts/trendGap.js) : ce à quoi chaque cours est comparé.
// 'average' : son cours moyen (écart en %) ; 'regression' : sa droite de régression (écart en écarts-types, σ).
// Choix gardé par le navigateur (préférence trendMode) ; absent : la moyenne.
import { ref } from 'vue'
import { readPreference, writePreference } from './preferences.js'

export const TREND_MODES = ['average', 'regression']

const stored = readPreference('trendMode')
export const trendMode = ref(TREND_MODES.includes(stored) ? stored : 'average')

export function setTrendMode(value) {
  if (!TREND_MODES.includes(value)) return
  trendMode.value = value
  writePreference('trendMode', value === 'average' ? null : value)
}
