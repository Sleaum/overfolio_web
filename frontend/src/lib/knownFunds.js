// Indices connus et leur composition (GET /api/funds/), partagés par les pages qui ventilent les ETF : Strategy
// (StrategyPage.vue, qui les relit chez iShares avec « Mettre à jour les ETF ») et Envelopes (« Zones géographiques par
// enveloppe », lib/charts/envelopes.js). Lus une seule fois ; sans réponse, liste vide : les ETF restent non ventilés.

import { ref } from 'vue'
import { getFunds } from './api.js'

/** Indices connus (réactif) : [{ key, index, names, tickers, exclude, exposures… }]. */
export const knownFunds = ref([])

/** @type {Promise<void> | null} */
let loading = null

/** Lance la lecture une fois (au premier graphique qui en a besoin) ; renvoie la liste connue pour l'instant. */
export function ensureFunds() {
  if (!loading) {
    loading = getFunds()
      .then((answer) => {
        knownFunds.value = answer?.funds ?? []
      })
      .catch(() => {
        knownFunds.value = [] // composition indisponible : les ETF gardent leur colonne Area
      })
  }
  return knownFunds.value
}

/** Liste relue ailleurs (Strategy, après « Mettre à jour les ETF ») : la même pour toutes les pages. */
export function setKnownFunds(list) {
  loading = loading ?? Promise.resolve()
  knownFunds.value = list ?? []
}
