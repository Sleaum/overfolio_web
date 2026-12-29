// Charge une table de l'API et expose son état (données, chargement, erreur).
// `source` : un nom de table, une ref ou une fonction qui renvoie le nom. Si le nom change, la table est rechargée.
// Pendant un rechargement de la même table, les anciennes données restent disponibles (pas de saut d'affichage).
// Lignes lues par le serveur (noms de colonnes canoniques, nombres, dates ISO : googlesheet/schema.py), montants dans
// la devise d'affichage (lib/displayCurrency.js). `raw: true` (page GoogleSheet) : cellules telles que la feuille
// les donne, en euros. `projection: true` (graphiques de Flow) : history avec le mois
// prochain, tiré de portfolio par le serveur (wealth/projection.py). `currency: 'EUR'` (page Taxes) : cette devise,
// quelle que soit la devise d'affichage.
// Dans la rubrique Charts en mode démo (lib/demo.js : GraphiquesLayout.vue fournit le profil), la table vient de la
// feuille de démo du profil, et elle est rechargée quand le profil change ou que la démo s'arrête.
// Après « Actualiser » (en-tête, lib/portfolioDate.js : dataVersion), une table déjà chargée de ta feuille est relue.

import { hasInjectionContext, inject, isRef, onMounted, ref, watch } from 'vue'
import { getDemoTable, getTable } from '../lib/api.js'
import { DEMO_KEY } from '../lib/demo.js'
import { DEFAULT_CURRENCY, displayCurrency } from '../lib/displayCurrency.js'
import { dataVersion } from '../lib/portfolioDate.js'

export function useTable(source, { immediate = true, raw = false, projection = false, currency: fixed = '' } = {}) {
  const read = () => (typeof source === 'function' ? source() : isRef(source) ? source.value : source)
  /** @type {import('vue').Ref<string> | null} */
  const demo = raw || !hasInjectionContext() ? null : inject(DEMO_KEY, null)
  const readDemo = () => demo?.value || ''

  const data = ref(null)
  const loading = ref(false)
  const error = ref(null) // { message, status }
  let loadedName = null
  let lastRequest = 0

  async function reload() {
    const name = read()
    if (!name) return
    const profile = readDemo()
    const key = `${profile}/${name}` // même nom, autre feuille (démo ou non) : on ne garde pas l'ancienne table

    const request = ++lastRequest // une réponse tardive ne doit pas écraser la plus récente
    if (key !== loadedName) data.value = null
    loading.value = true
    error.value = null
    try {
      const currency = raw ? '' : fixed || displayCurrency.value
      const shown = currency === DEFAULT_CURRENCY ? '' : currency
      const body = profile
        ? await getDemoTable(profile, name, shown, { projection })
        : await getTable(name, shown, { projection, raw })
      if (request !== lastRequest) return
      data.value = body
      loadedName = key
    } catch (err) {
      if (request !== lastRequest) return
      data.value = null
      loadedName = null
      error.value = { message: err.message, status: err.status ?? 0 }
    } finally {
      if (request === lastRequest) loading.value = false
    }
  }

  if (typeof source === 'function' || isRef(source)) {
    watch(read, () => reload())
  }
  if (demo) watch(readDemo, () => reload())
  // « Actualiser » de l'en-tête (lib/portfolioDate.js) : la base vient d'être relue depuis la feuille
  watch(dataVersion, () => {
    if (!readDemo() && loadedName !== null) reload()
  })
  if (immediate) onMounted(reload)

  return { data, loading, error, reload }
}
