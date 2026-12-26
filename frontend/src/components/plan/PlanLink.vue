<!-- Renvoie à la page « Your plan », au groupe `group` : une information ne se saisit qu'à un endroit. -->
<template>
  <button
    type="button"
    class="font-semibold text-accent underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    :data-testid="`plan-link-${group}`"
    @click="go"
  >
    <slot>{{ t('planBar.editIn', { group: t(group === 'target' ? 'targetPage.settings.title' : `planBar.groups.${group}`) }) }}</slot>
  </button>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { PLAN_GROUPS, PLAN_INPUTS_PATH, openPlanGroup } from '../../lib/planForm.js'

const props = defineProps({
  group: { type: String, required: true, validator: (value) => value === 'target' || PLAN_GROUPS.includes(value) },
})

const { t } = useI18n()
const router = useRouter()

function go() {
  openPlanGroup(props.group)
  router?.push(PLAN_INPUTS_PATH)
}
</script>
