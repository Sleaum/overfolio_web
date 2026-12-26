// Formulaire « Ton plan » du menu de Plan (components/plan/PlanForm.vue) : le groupe ouvert, pour qu'une page puisse y
// renvoyer (`openPlanGroup('lifestyle')`, bouton PlanLink.vue).

import { ref } from 'vue'

/** Les groupes du formulaire, dans l'ordre. */
export const PLAN_GROUPS = ['goal', 'savings', 'lifestyle', 'assumptions', 'you', 'portfolio']

/** { key, at } : dernier groupe demandé ; `at` change à chaque demande, même pour le même groupe. */
export const requestedGroup = ref(null)

export function openPlanGroup(key) {
  requestedGroup.value = { key, at: (requestedGroup.value?.at ?? 0) + 1 }
}
