// Prix des actifs de « Patrimoine par devise » (GET /api/benchmarks/assets/, backend/benchmarks/assets.py), gardés le
// temps de la visite : un actif retiré puis remis s'affiche aussitôt. Demandés par le choix des actifs
// (components/charts/AssetPicker.vue) pour la devise principale et le premier mois du graphique ; le graphique lit
// assetPoints et se redessine quand ils arrivent.

import { computed, ref, shallowRef } from 'vue'
import { apiMessage, getAssetPrices } from './api.js'

const store = shallowRef({}) // « EUR|gold » -> { from, points }
const pending = ref(0)
const keyOf = (currency, id) => `${currency}|${id}`

/** Vrai pendant une lecture. */
export const assetPricesLoading = computed(() => pending.value > 0)
/** Dernière erreur (message déjà traduit), sinon ''. */
export const assetPricesError = ref('')

/** Prix connus d'un actif dans une devise : [[iso, prix]], triés ; [] tant qu'ils ne sont pas lus. */
export const assetPoints = (currency, id) => store.value[keyOf(currency, id)]?.points ?? []

/** Lit les prix qui manquent. Un actif sans prix reçu sera redemandé la prochaine fois. */
export async function loadAssetPrices({ ids, currency, from }) {
  const missing = ids.filter((id) => !(store.value[keyOf(currency, id)]?.from <= from))
  if (!missing.length) return
  pending.value += 1
  try {
    const body = await getAssetPrices({ ids: missing, currency, from })
    const read = body.series.filter((item) => item.points.length)
    store.value = { ...store.value, ...Object.fromEntries(read.map((item) => [keyOf(currency, item.id), { from, points: item.points }])) }
    assetPricesError.value = body.error ? apiMessage(body.error) : ''
  } catch (error) {
    assetPricesError.value = error.message
  } finally {
    pending.value -= 1
  }
}

/** Oublie les prix lus (tests). */
export function forgetAssetPrices() {
  store.value = {}
  assetPricesError.value = ''
}
