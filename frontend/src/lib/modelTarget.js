// Cible de la page Models > Target, gardée sur le profil (PUT /api/profile/ {"model_target": …}) : celui du compte
// connecté, sinon celui du site. Chargée avec le profil (lib/profile.js), enregistrée à chaque changement ;
// enregistrement et retour en arrière : lib/profileSetting.js.
// L'année, le versement et le rendement affichés viennent de ton objectif (targetView, lib/goal.js) ; ceux de la cible
// ne sont plus que lus en secours.
// Forme : { year, basis: 'types' | 'classes', types: { type: % }, classes: { classe: % }, monthly: nombre | null,
//          rate: rendement annuel moyen en % (intérêts composés) | null, monthlyEnd: dernière année de versements | null,
//          withdrawal: retrait par an | null, withdrawalStart: première année de retrait | null,
//          withdrawalGrowth: hausse annuelle du retrait en % | null (3 %), usageTargets: { type: montant } (patrimoine
//          d'usage visé, en monnaie d'aujourd'hui ; absent : celui d'aujourd'hui), usageInflation: % par an | null
//          (aucune), usageYear: année cible de l'usage | null (celle de la cible) }.

import { computed } from 'vue'
import { displayCurrency } from './displayCurrency.js'
import { goalFor, profileGoal, updateGoal } from './goal.js'
import { createProfileSetting } from './profileSetting.js'
import { BASES, DEFAULT_YEAR } from './target.js'

const EMPTY = () => ({
  year: DEFAULT_YEAR,
  basis: 'types',
  types: {},
  classes: {},
  monthly: null,
  rate: null,
  monthlyEnd: null,
  withdrawal: null,
  withdrawalStart: null,
  withdrawalGrowth: null,
  usageTargets: {},
  usageInflation: null,
  usageYear: null,
})

function normalize(value) {
  const base = EMPTY()
  if (!value || typeof value !== 'object' || !Object.keys(value).length) return base
  return {
    year: Number.isInteger(value.year) ? value.year : base.year,
    basis: BASES.includes(value.basis) ? value.basis : base.basis,
    types: { ...(value.types ?? {}) },
    classes: { ...(value.classes ?? {}) },
    monthly: typeof value.monthly === 'number' ? value.monthly : null,
    rate: typeof value.rate === 'number' ? value.rate : null,
    monthlyEnd: Number.isInteger(value.monthlyEnd) ? value.monthlyEnd : null,
    withdrawal: typeof value.withdrawal === 'number' ? value.withdrawal : null,
    withdrawalStart: Number.isInteger(value.withdrawalStart) ? value.withdrawalStart : null,
    withdrawalGrowth: typeof value.withdrawalGrowth === 'number' ? value.withdrawalGrowth : null,
    usageTargets: { ...(value.usageTargets ?? {}) },
    usageInflation: typeof value.usageInflation === 'number' ? value.usageInflation : null,
    usageYear: Number.isInteger(value.usageYear) ? value.usageYear : null,
  }
}

export const modelTargetSetting = createProfileSetting({
  field: 'model_target',
  default: EMPTY,
  validate: normalize,
  serialize: (target) => (JSON.stringify(target) === JSON.stringify(EMPTY()) ? {} : target), // {} = effacée
})

/** Cible en cours (réactive). */
export const modelTarget = modelTargetSetting.value
/** Dernière erreur d'enregistrement (message déjà traduit), sinon ''. */
export const targetError = modelTargetSetting.error

// Année, versement mensuel et rendement : ceux de ton objectif (lib/goal.js, profil `goal`, partagé avec Simulation),
// sinon ceux gardés autrefois dans la cible (model_target), lus en secours. Changés ici, ils vont dans ton objectif.
const GOAL_FIELDS = ['year', 'monthly', 'rate']

/** Ce qui, dans la cible affichée, vient de ton objectif : { year, monthly, rate } (vrai si c'est le cas). */
export const fromGoal = computed(() => {
  const mine = goalFor(profileGoal.value, displayCurrency.value)
  return { year: Boolean(mine.iso), monthly: mine.monthly !== null, rate: mine.rate !== null }
})

/**
 * Cible affichée par Models > Target (réactive) : la cible du profil, avec l'année, le versement et le rendement de ton
 * objectif ; `date` : la date de ton objectif, jusqu'où va la projection (sinon le 31 décembre de l'année visée).
 */
export const targetView = computed(() => {
  const mine = goalFor(profileGoal.value, displayCurrency.value)
  const base = modelTarget.value
  return {
    ...base,
    year: mine.iso ? Number(mine.iso.slice(0, 4)) : base.year,
    date: mine.iso ?? yearToDate(base.year, null),
    monthly: mine.monthly ?? base.monthly,
    rate: mine.rate ?? base.rate,
  }
})

/** Année -> date de ton objectif : même jour et même mois que la date gardée, sinon le 31 décembre. */
export function yearToDate(year, date) {
  return `${year}-${date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(5) : '12-31'}`
}

/**
 * Change la cible (affichée tout de suite) et l'enregistre sur le profil. L'année, le versement et le rendement vont
 * dans ton objectif (lib/goal.js) ; le reste (base, pourcentages, fin des versements, retraits) dans la cible.
 */
export function updateTarget(patch) {
  const goalPatch = {}
  if ('year' in patch) goalPatch.date = yearToDate(patch.year, profileGoal.value.date)
  if ('monthly' in patch) goalPatch.monthly = patch.monthly
  if ('rate' in patch) goalPatch.rate = patch.rate
  const rest = Object.fromEntries(Object.entries(patch).filter(([key]) => !GOAL_FIELDS.includes(key)))
  const saves = []
  if (Object.keys(goalPatch).length) saves.push(updateGoal(goalPatch, displayCurrency.value))
  if (Object.keys(rest).length) saves.push(modelTargetSetting.set({ ...modelTarget.value, ...rest }))
  return Promise.all(saves)
}

/** Efface la cible du profil. */
export const clearTarget = () => modelTargetSetting.set(EMPTY())
