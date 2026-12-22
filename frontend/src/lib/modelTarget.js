// Cible de la page Plan > Allocation, gardée sur le profil (PUT /api/profile/ {"model_target": …}) : celui du compte
// connecté, sinon celui du site. Chargée avec le profil (lib/profile.js), enregistrée à chaque changement ;
// enregistrement et retour en arrière : lib/profileSetting.js.
// L'année, le versement, le rendement et l'inflation viennent de ton plan (lib/plan.js) ; ceux de la cible (year, monthly,
// rate, usageInflation, usageYear) ne sont plus que lus en secours, pour qui n'a encore rien réglé dans le plan.
// Forme : { year, basis: 'types' | 'classes', types: { type: % }, classes: { classe: % }, monthly: nombre | null,
//          rate: rendement annuel moyen en % (intérêts composés) | null, monthlyEnd: dernière année de versements | null,
//          withdrawal: retrait par an | null, withdrawalStart: première année de retrait | null,
//          withdrawalGrowth: hausse annuelle du retrait en % | null (3 %), usageTargets: { type: montant } (patrimoine
//          d'usage visé, en monnaie d'aujourd'hui ; absent : celui d'aujourd'hui), usageInflation: % par an | null
//          (aucune), usageYear: année cible de l'usage | null (celle de la cible) }.

import { computed } from 'vue'
import { profileGoal } from './goal.js'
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

/**
 * Cible affichée (réactive) : la cible du profil, avec l'année de ton plan (lib/goal.js) quand il a une date ; sinon
 * l'ancienne année gardée dans la cible.
 */
export const targetView = computed(() => {
  const date = profileGoal.value?.date ?? null
  return { ...modelTarget.value, year: date ? Number(date.slice(0, 4)) : modelTarget.value.year }
})

/** Change la cible (affichée tout de suite) et l'enregistre sur le profil. */
export const updateTarget = (patch) => modelTargetSetting.set({ ...modelTarget.value, ...patch })

/** Efface la cible du profil. */
export const clearTarget = () => modelTargetSetting.set(EMPTY())
