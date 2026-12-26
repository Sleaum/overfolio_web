// Simulation de Monte-Carlo de ton plan : point de départ, réglages avancés et paramètres (lib/monteCarloSettings.js), et
// calcul dans un Web Worker (lib/simulation.worker.js). Partagé par la page Monte Carlo et par « Après ton objectif »
// (components/plan/WithdrawalPhase.vue) : les mêmes réglages, donc les mêmes trajectoires.
//
//   const { state, start, settings, params, reset } = useMonteCarlo()
//   state      { status: 'loading' | 'unavailable' | 'ready', message, link } (components/plan/PortfolioUnavailable.vue)
//   settings   réglages avancés (réactifs), retenus par le navigateur (préférence `simulation`)
//   const { result, computing } = useSimulationWorker('fan', () => ({ params: params.value }))

import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { t } from '../i18n/index.js'
import { displayCurrency } from '../lib/displayCurrency.js'
import { COMMON_SETTINGS, loadMonteCarloSettings, monteCarloParams, monteCarloStart, savedSimulation, simulationVersion } from '../lib/monteCarloSettings.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { usePlan } from './usePlan.js'
import { useTestedPortfolio } from './useTestedPortfolio.js'

const SHEET_LINK = () => ({ to: '/googlesheet', label: t('chartUi.openSheet') })

/** Hypothèses déjà retenues, pour ne pas perdre celles d'un autre portefeuille testé. */
function savedAssets() {
  try {
    return JSON.parse(readPreference('simulation') ?? 'null')?.assets ?? {}
  } catch {
    return {}
  }
}

export function useMonteCarlo() {
  const { ready, portfolio, sheet, current } = usePlan()
  const { state: tested, fallback } = useTestedPortfolio()

  const start = computed(() => {
    if (!ready.value) return null
    const testable = tested.value.status === 'ready' ? tested.value.testable : null
    return monteCarloStart({ plan: current.value, positions: sheet.value.positions, tested: testable, from: sheet.value.from })
  })

  const state = computed(() => {
    if (!ready.value) return { status: 'loading' }
    if (start.value) return { status: 'ready' }
    // Ta cible ou un modèle : la raison donnée par le portefeuille testé ; ta répartition : ta feuille
    if (current.value.source !== 'today') return tested.value
    const error = portfolio.error.value
    return {
      status: 'unavailable',
      message: error ? t('testedPortfolio.unavailable.sheet', { message: error.message }) : t('simulationPage.noPositive'),
      link: SHEET_LINK(),
    }
  })

  const settings = reactive({ assets: {} })
  // Relus quand les actifs simulés changent : autre portefeuille testé, feuille actualisée
  const names = computed(() => start.value?.assets.map((asset) => `${asset.name}:${asset.assumption?.mu ?? ''}`).join('|') ?? '')
  const load = () => start.value && Object.assign(settings, loadMonteCarloSettings(start.value, displayCurrency.value))
  watch([names, simulationVersion], load, { immediate: true })
  watch(
    settings,
    (value) => {
      if (names.value) writePreference('simulation', JSON.stringify({ ...value, assets: { ...savedAssets(), ...value.assets } }))
    },
    { deep: true },
  )
  // Réinitialise les réglages de la page ; ceux de « Ton plan » (frais, prêt…) restent
  function reset() {
    const saved = savedSimulation(displayCurrency.value)
    const common = Object.fromEntries(COMMON_SETTINGS.filter((key) => saved[key] !== undefined).map((key) => [key, saved[key]]))
    writePreference('simulation', Object.keys(common).length ? JSON.stringify({ ...common, currency: displayCurrency.value }) : null)
    load()
  }

  // Attend que les hypothèses de chaque actif simulé soient chargées
  const loaded = computed(() => Boolean(start.value?.assets.every((asset) => settings.assets[asset.name])))
  const params = computed(() => (loaded.value ? monteCarloParams(start.value, settings, current.value) : null))

  return { state, start, settings, params, reset, fallback }
}

/**
 * Lance le calcul `kind` ('fan' ou 'withdrawals') dans un Web Worker à chaque changement de `message()` ({ params, … } ;
 * params null : rien à calculer), un peu après la dernière modification. Seule la réponse à la dernière demande est prise.
 */
export function useSimulationWorker(kind, message, { first = 0, next = 350 } = {}) {
  const result = ref(null)
  const computing = ref(false)
  let worker = null
  let timer = null
  let lastId = 0

  function run(body) {
    if (typeof Worker === 'undefined') return // sans Web Worker (tests), pas de simulation
    const id = ++lastId
    try {
      worker ??= new Worker(new URL('../lib/simulation.worker.js', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }) => {
        if (data.id !== lastId) return
        computing.value = false
        if (data.error) console.error(data.error)
        else result.value = data.result
      }
      worker.postMessage({ id, kind, ...JSON.parse(JSON.stringify(body)) })
      computing.value = true
    } catch (err) {
      console.error(err)
      computing.value = false
    }
  }

  watch(
    message,
    (body) => {
      clearTimeout(timer)
      if (body?.params) timer = setTimeout(() => run(body), result.value ? next : first)
    },
    { deep: true, immediate: true },
  )
  onBeforeUnmount(() => {
    clearTimeout(timer)
    worker?.terminate()
  })

  return { result, computing }
}
