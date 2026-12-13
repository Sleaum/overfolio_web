// Graphique « Patrimoine par devise » (lib/charts/flowCurrency.js) : où commence l'axe des montants.
// 'zero' (défaut) : chaque échelle part de 0 ; 'min' : juste sous le plus petit montant de la période (la devise et le
// mois les plus bas), pour agrandir les écarts entre devises. Choix gardé par le navigateur (lib/preferences.js).

import { ref } from 'vue'
import { readPreference, writePreference } from './preferences.js'

export const CURRENCY_AXIS_STARTS = ['zero', 'min']

const stored = readPreference('currencyAxis')
export const currencyAxisStart = ref(CURRENCY_AXIS_STARTS.includes(stored) ? stored : 'zero')

export function setCurrencyAxisStart(value) {
  if (!CURRENCY_AXIS_STARTS.includes(value)) return
  currencyAxisStart.value = value
  writePreference('currencyAxis', value === 'zero' ? null : value)
}
