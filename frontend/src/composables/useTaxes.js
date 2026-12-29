// Page Taxes et ligne « Impôt estimé » d'Annual review : tables en euros, cours extrêmes des mois de vente, ventes
// repérées et impôt estimé de chaque année (lib/taxes/). Règles françaises : tout est calculé et montré en euros, quelle
// que soit la devise d'affichage. En démo, pas d'appel aux cours : les prix des deux relevés servent de fourchette.
//
//   const { status, error, missingTable, reload, years, estimateOf, … } = useTaxes()

import { computed, inject, ref, watch } from 'vue'
import { usePageModel } from './usePageModel.js'
import { getPriceRanges } from '../lib/api.js'
import { DEMO_KEY } from '../lib/demo.js'
import { taxSettings } from '../lib/taxSettings.js'
import { estimateYear, placementIncome, sumSales } from '../lib/taxes/estimate.js'
import { rulesOf } from '../lib/taxes/rules.js'
import { findSales, findWindows, readPositions } from '../lib/taxes/sales.js'
import { usageSubtypes } from '../lib/usageWealth.js'

const EUR = { currency: 'EUR' }
const BATCH = 400 // périodes par appel (MAX_LINES du serveur)
const RETRIES = 6 // cours pas encore tous lus par le serveur : on redemande

export function useTaxes() {
  const demo = inject(DEMO_KEY, null)
  const { status, model, error, missingTable, tables, reload } = usePageModel({
    required: [{ name: 'history', projection: true, ...EUR }],
    optional: ['portfolio', 'envelopes', 'income'].map((name) => ({ name, ...EUR })),
    waitOptional: true,
    build: ({ history, portfolio, envelopes }) => {
      const positions = readPositions(history, { portfolio, envelopes, usageNames: usageSubtypes.value })
      return { positions, windows: findWindows(positions) }
    },
  })

  const ranges = ref(new Map())
  const loadingPrices = ref(false)
  let request = 0
  watch(
    () => (status.value === 'ready' ? model.value.windows : null),
    async (windows) => {
      const mine = ++request
      ranges.value = new Map()
      loadingPrices.value = false
      if (!windows?.length || demo?.value) return
      loadingPrices.value = true
      try {
        const found = new Map()
        for (let start = 0; start < windows.length; start += BATCH) {
          const batch = windows.slice(start, start + BATCH)
          for (let attempt = 0; attempt < RETRIES; attempt += 1) {
            const body = await getPriceRanges(batch.map(({ key, from, to }) => ({ key, from, to })))
            if (mine !== request) return
            body.ranges.forEach((range, index) => range && found.set(batch[index].id, range))
            ranges.value = new Map(found)
            if (!body.pending) break
          }
        }
      } catch {
        // cours indisponibles : chaque vente garde les prix de ses deux relevés, et le dit
      } finally {
        if (mine === request) loadingPrices.value = false
      }
    },
    { immediate: true },
  )

  const sales = computed(() => (status.value === 'ready' ? findSales(model.value.positions, ranges.value) : []))
  /** Années qui ont un relevé d'arrivée, de la plus récente à la plus ancienne. */
  const years = computed(() =>
    status.value === 'ready' ? [...new Set(model.value.positions.records.slice(1).map(({ key }) => key.slice(0, 4)))].sort().reverse() : [],
  )
  const sumsOf = (year) => sumSales(sales.value, year, taxSettings.value.ignored)
  const receivedOf = (year) => placementIncome(tables.income.data.value, year, tables.envelopes.data.value)
  /** Estimation d'une année (lib/taxes/estimate.js) ; null si le site n'a pas ses règles. */
  const estimateOf = (year) => estimateYear({ rules: rulesOf(year), entry: taxSettings.value.years[year], sums: sumsOf(year), received: receivedOf(year) })
  const unmeasured = computed(() => model.value?.positions?.unmeasured ?? [])

  return { status, error, missingTable, model, tables, reload, years, sumsOf, receivedOf, estimateOf, unmeasured, loadingPrices }
}
