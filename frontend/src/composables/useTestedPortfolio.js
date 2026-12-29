// Portefeuille testé par une méthode de Projection ou de Risk : celui de ton plan (champ « Portefeuille testé » de Your plan,
// composables/usePlan.js) : ta répartition d'aujourd'hui (ton patrimoine financier net, rangé par classe d'actifs comme
// dans Plan > Your plan ; ta résidence et ta voiture n'y sont pas, lib/usageWealth.js), ta cible de Plan > Your plan, ou un
// portefeuille modèle de Explore > Allocation. Ce module dit ce qui est testé, ou pourquoi ce n'est pas possible.
//
//   const tested = useTestedPortfolio()
//   tested.state   { status: 'loading' | 'unavailable' | 'ready', message, link, testable }
//                  testable : partie testable de la répartition (testable() de lib/backtest.js)
//   tested.name    nom court du portefeuille (« Ton portefeuille », « Ta cible », nom du modèle)
//   tested.amount  montant testé, dans la devise d'affichage : le départ de ton plan, sans la part écartée faute
//                  d'historique ; null tant que la feuille n'est pas lue (ou si elle est illisible)
//   tested.fallback()   met le 60/40 dans ton plan (à annuler si besoin), quand le portefeuille choisi ne peut pas être testé

import { computed } from 'vue'
import { t } from '../i18n/index.js'
import { MODEL_CHOICES, sheetClasses, targetClasses, testable } from '../lib/backtest.js'
import { modelTarget } from '../lib/modelTarget.js'
import { usageSubtypes, withoutUsage } from '../lib/usageWealth.js'
import { usePlan } from './usePlan.js'

/** Portefeuille proposé quand celui choisi ne peut pas être testé. */
export const FALLBACK_SOURCE = 'model:sixtyForty'

const SHEET_LINK = () => ({ to: '/googlesheet', label: t('chartUi.openSheet') })

/** Nom court d'un portefeuille testé (`source` du plan). */
export function sourceName(source) {
  if (source === 'today') return t('testedPortfolio.source.todayShort')
  if (source === 'target') return t('testedPortfolio.source.targetShort')
  return MODEL_CHOICES.find((choice) => `model:${choice.key}` === source)?.name ?? ''
}

export function useTestedPortfolio() {
  const { portfolio, current, set } = usePlan()
  const source = computed(() => current.value.source)
  const name = computed(() => sourceName(source.value))

  const state = computed(() => {
    let classes = null
    if (source.value === 'today') {
      if (!portfolio.data.value && !portfolio.error.value) return { status: 'loading' }
      if (portfolio.error.value) {
        return { status: 'unavailable', message: t('testedPortfolio.unavailable.sheet', { message: portfolio.error.value.message }), link: SHEET_LINK() }
      }
      classes = sheetClasses(withoutUsage(portfolio.data.value, usageSubtypes.value), 'net')
      if (!classes) return { status: 'unavailable', message: t('testedPortfolio.unavailable.sheetEmpty'), link: SHEET_LINK() }
    } else if (source.value === 'target') {
      classes = targetClasses(modelTarget.value)
      if (!classes) {
        return {
          status: 'unavailable',
          message: t('testedPortfolio.unavailable.target'),
          link: { to: '/plan/your-plan#plan-group-target', label: t('testedPortfolio.unavailable.openTarget') },
        }
      }
    } else {
      classes = MODEL_CHOICES.find((choice) => `model:${choice.key}` === source.value)?.classes ?? null
    }
    const tested = testable(classes)
    if (!tested) return { status: 'unavailable', message: t('testedPortfolio.unavailable.nothing'), link: null }
    return { status: 'ready', testable: tested }
  })

  const amount = computed(() => {
    if (state.value.status !== 'ready' || !(current.value.start > 0)) return null
    return current.value.start * (1 - state.value.testable.excluded)
  })

  return { state, source, name, amount, fallback: () => set('source', FALLBACK_SOURCE) }
}
