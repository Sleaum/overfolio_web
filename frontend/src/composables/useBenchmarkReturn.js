// Performance de l'ETF de comparaison sur la période d'un bilan (Annual review, Month review) : le premier ETF choisi sur
// Performance (lib/benchmarks.js, GET /api/benchmarks/), du relevé de départ à celui d'arrivée, dividendes réinvestis,
// dans la devise affichée. Une réponse en retard (autre période, autre devise) est ignorée.
//
//   const { name, rate, error } = useBenchmarkReturn(review) // review : ref { start: { iso }, end: { iso } } ou null

import { computed, ref, watch } from 'vue'
import { t } from '../i18n/index.js'
import { getBenchmarks } from '../lib/api.js'
import { BENCHMARK_NAMES, alignBenchmark, selectedBenchmarks } from '../lib/benchmarks.js'
import { displayCurrency } from '../lib/displayCurrency.js'

export function useBenchmarkReturn(review) {
  const id = computed(() => selectedBenchmarks.value[0] ?? 'msciWorld')
  const answer = ref({ key: '', points: null, error: '' })
  const wanted = computed(() => (review.value ? JSON.stringify([id.value, displayCurrency.value, review.value.start.iso]) : ''))
  watch(
    wanted,
    async (key) => {
      if (!key) return
      const [bench, currency, from] = JSON.parse(key)
      try {
        const body = await getBenchmarks({ ids: [bench], currency, from })
        if (key === wanted.value) answer.value = { key, points: body.series?.[0]?.points ?? null, error: body.error ? t(`apiErrors.${body.error}`) : '' }
      } catch (err) {
        if (key === wanted.value) answer.value = { key, points: null, error: err.message }
      }
    },
    { immediate: true },
  )
  const rate = computed(() => {
    const period = review.value
    if (!period || answer.value.key !== wanted.value || !answer.value.points?.length) return null
    const aligned = alignBenchmark([period.start, period.end], answer.value.points)
    return aligned.startIso === period.start.iso ? aligned.values[1] : null
  })
  return { name: computed(() => BENCHMARK_NAMES[id.value]), rate, error: computed(() => answer.value.error) }
}
