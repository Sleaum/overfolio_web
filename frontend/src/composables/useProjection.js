// Point de départ, versement et objectif des méthodes de Simulation qui projettent ton patrimoine jusqu'à un objectif
// (Scenarios, Bootstrap, Regimes, Macro factors). Valeurs proposées comme sur Monte Carlo :
// - départ : ton patrimoine net d'aujourd'hui (table portfolio : actifs moins dettes) ;
// - versement mensuel : celui de ton objectif (lib/goal.js, sur ton profil), sinon la moyenne des 12 derniers mois
//   complets de inout (entrées - sorties - impôts) ;
// - objectif : ton objectif (profil), sinon la prochaine ligne d'objectif de history, sinon le double du départ dans
//   15 ans (proposedGoal de lib/goal.js).
// Les réglages vivent dans `prefs.projection` de la page (sa préférence), avec la devise de leurs montants : dans une
// autre devise d'affichage, les valeurs proposées les remplacent.
//
//   const projection = useProjection(prefs, tested.portfolio)
//   projection.ready     tables lues (ou en erreur) : réglages prêts
//   projection.months    horizon en mois : jusqu'à la date de l'objectif (15 ans si elle est passée)
//   projection.goal      { amount, iso, months } ou null
//   projection.hints     phrases d'aide des champs (d'où viennent les valeurs proposées)
//   projection.reset()   revient aux valeurs proposées

import { computed, watch } from 'vue'
import { t } from '../i18n/index.js'
import { displayCurrency } from '../lib/displayCurrency.js'
import { addMonths, monthsBetween } from '../lib/projection.js'
import { averageContribution, readGoals, readPortfolio } from '../lib/simulation.js'
import { profileGoal, proposedGoal } from '../lib/goal.js'
import { useTable } from './useTable.js'

const settled = (table) => Boolean(table.data.value || table.error.value)
const attempt = (fn) => {
  try {
    return fn()
  } catch {
    return null
  }
}

export function useProjection(prefs, portfolio) {
  const inout = useTable('inout')
  const history = useTable('history')

  const today = new Date().toISOString().slice(0, 10)
  const read = computed(() => (portfolio.data.value ? attempt(() => readPortfolio(portfolio.data.value)) : null))
  const startDate = computed(() => read.value?.date || today)
  const netWorth = computed(() => (read.value ? read.value.assets.reduce((sum, asset) => sum + asset.amount, 0) - read.value.debt : null))
  const average = computed(() => (inout.data.value ? attempt(() => averageContribution(inout.data.value)) : null))
  const goals = computed(() => (history.data.value ? attempt(() => readGoals(history.data.value, startDate.value)) ?? [] : []))
  const ready = computed(() => settled(portfolio) && settled(inout) && settled(history))

  const proposed = computed(() =>
    proposedGoal({
      goal: profileGoal.value,
      currency: displayCurrency.value,
      historyGoal: goals.value[0] ?? null,
      average: average.value,
      start: Math.max(0, Math.round(netWorth.value ?? 100_000)),
      from: startDate.value,
      fallbackDate: addMonths(startDate.value, 15 * 12),
    }),
  )

  function defaults() {
    const { goalAmount, goalDate, contribution } = proposed.value
    return {
      currency: displayCurrency.value,
      start: Math.max(0, Math.round(netWorth.value ?? 100_000)),
      contribution,
      goalAmount,
      goalDate,
    }
  }

  function valid(p) {
    return (
      p &&
      p.currency === displayCurrency.value &&
      ['start', 'contribution', 'goalAmount'].every((key) => Number.isFinite(Number(p[key]))) &&
      /^\d{4}-\d{2}-\d{2}$/.test(p.goalDate ?? '')
    )
  }

  watch(
    ready,
    (ok) => {
      if (ok && !valid(prefs.projection)) prefs.projection = defaults()
    },
    { immediate: true },
  )

  const reset = () => (prefs.projection = defaults())

  const goalMonths = computed(() => (prefs.projection ? monthsBetween(startDate.value, prefs.projection.goalDate) : 0))
  const months = computed(() => (goalMonths.value > 0 ? goalMonths.value : 15 * 12))
  const goal = computed(() => {
    const p = prefs.projection
    if (!p || !(Number(p.goalAmount) > 0) || goalMonths.value <= 0) return null
    return { amount: Number(p.goalAmount), iso: p.goalDate, months: goalMonths.value }
  })

  const hints = computed(() => {
    const source = proposed.value.source
    return {
      start: netWorth.value === null ? t('projectionInputs.hint.startManual') : t('projectionInputs.hint.start'),
      contribution: {
        profile: t('projectionInputs.hint.contributionProfile'),
        inout: t('projectionInputs.hint.contribution'),
        manual: t('projectionInputs.hint.contributionManual'),
      }[source.contribution],
      goal: { profile: t('projectionInputs.hint.goalProfile'), history: t('projectionInputs.hint.goal'), default: t('projectionInputs.hint.goalManual') }[source.goal],
    }
  })

  /** Valeurs numériques des réglages (une case vide compte pour 0). */
  const values = computed(() => ({
    start: Math.max(0, Number(prefs.projection?.start) || 0),
    contribution: Number(prefs.projection?.contribution) || 0,
  }))

  return { ready, startDate, months, goal, hints, values, reset }
}
