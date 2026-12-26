<!-- Renvoie au formulaire « Ton plan » (menu de gauche), groupe `group` ouvert : une information ne se saisit qu'une fois. -->
<template>
  <button
    type="button"
    class="font-semibold text-accent underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    :data-testid="`plan-link-${group}`"
    @click="openPlanGroup(group)"
  >
    {{ t('planBar.editIn', { group: t(`planBar.groups.${group}`) }) }}
  </button>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { PLAN_GROUPS, openPlanGroup } from '../../lib/planForm.js'

defineProps({
  group: { type: String, required: true, validator: (value) => PLAN_GROUPS.includes(value) },
})

const { t } = useI18n()
</script>
