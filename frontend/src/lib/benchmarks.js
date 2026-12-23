// ETF de comparaison de la page Performance (/charts/performance) : ta performance cumulée (TWR) face à celle d'ETF
// capitalisants. Les cours viennent du serveur (backend/benchmarks, GET /api/benchmarks/), déjà convertis dans la
// devise d'affichage avec les taux BCE.
//
// - BENCHMARK_IDS : les ETF proposés, mêmes identifiants que backend/benchmarks/yahoo.py (BENCHMARKS) ;
// - selectedBenchmarks : ceux que tu compares, gardés par le navigateur (préférence `benchmarks`) ; au moins un ;
// - alignBenchmark : la performance cumulée d'un ETF aux dates de tes relevés.
import { ref } from 'vue'
import { readPreference, writePreference } from './preferences.js'

/** ETF proposés, dans l'ordre du menu « Ajouter un ETF ». */
export const BENCHMARK_IDS = ['msciWorld', 'sp500', 'nasdaq100', 'acwi', 'cac40']

/** Noms courts affichés (noms de marché : pas traduits). */
export const BENCHMARK_NAMES = {
  sp500: 'S&P 500',
  msciWorld: 'MSCI World',
  nasdaq100: 'Nasdaq 100',
  acwi: 'MSCI ACWI',
  cac40: 'CAC 40',
}

export const DEFAULT_BENCHMARKS = ['msciWorld']

/** Liste enregistrée « msciWorld,sp500 » -> identifiants connus, sans doublon ; vide ou illisible : le défaut. */
export function parseBenchmarks(text) {
  const ids = [...new Set(String(text ?? '').split(','))].filter((id) => BENCHMARK_IDS.includes(id))
  return ids.length ? ids : [...DEFAULT_BENCHMARKS]
}

export const selectedBenchmarks = ref(parseBenchmarks(readPreference('benchmarks')))

export function setBenchmarks(ids) {
  const next = parseBenchmarks(ids.join(','))
  selectedBenchmarks.value = next
  writePreference('benchmarks', next.join(','))
}

/** Cours `points` ([[iso, cours]], triés) -> (date) => dernier [iso, cours] connu ce jour-là ou avant, sinon null. */
export function lastPointReader(points) {
  return (iso) => {
    let low = 0
    let high = points.length - 1
    let found = null
    while (low <= high) {
      const mid = (low + high) >> 1
      if (points[mid][0] <= iso) {
        found = points[mid]
        low = mid + 1
      } else high = mid - 1
    }
    return found
  }
}

/**
 * Performance cumulée d'un ETF aux dates de `series` (relevés de computeReturns : [{ iso }]), à partir des cours
 * `points` ([[iso, cours]], triés). Cours d'une date : le dernier connu ce jour-là ou avant (week-end, jour férié).
 * Base : le cours au premier relevé, sinon au premier relevé qui en a un (`startIso`, ETF plus récent que la période).
 * Renvoie { values: [fraction | null] (une par relevé), startIso } ; startIso vide si aucun cours.
 */
export function alignBenchmark(series, points) {
  const lastPoint = lastPointReader(points)
  const prices = series.map((point) => lastPoint(point.iso)?.[1] ?? null)
  const first = prices.findIndex((price) => price !== null && price > 0)
  if (first < 0) return { values: series.map(() => null), startIso: '' }
  const base = prices[first]
  return {
    values: prices.map((price, index) => (index < first || price === null ? null : price / base - 1)),
    startIso: series[first].iso,
  }
}
