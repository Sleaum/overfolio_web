// Graphique « Entrées, sorties et impôts » de Flow (lib/charts/inout.js) : quelles lignes de inout il montre, d'après sa
// colonne Wealth (lib/flowWealth.js) : 'all' (toutes, défaut), 'financial' ou 'usage'. Sans la colonne, le choix n'est
// pas proposé et tout est montré. Choix gardé par le navigateur (lib/preferences.js).

import { ref } from 'vue'
import { readPreference, writePreference } from './preferences.js'

export const INOUT_SCOPES = ['all', 'financial', 'usage']

const stored = readPreference('inoutScope')
export const inoutScope = ref(INOUT_SCOPES.includes(stored) ? stored : 'all')

export function setInoutScope(value) {
  if (!INOUT_SCOPES.includes(value)) return
  inoutScope.value = value
  writePreference('inoutScope', value === 'all' ? null : value)
}
