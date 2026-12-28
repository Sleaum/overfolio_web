<!-- « Voir sur le graphique », sous un champ de Your plan : mène à son repère ①②③④ (lib/planJump.js). `marker` : clé du repère. -->
<template>
  <button
    type="button"
    class="mt-1 text-xs font-semibold text-accent underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    :data-testid="`chart-jump-${marker}`"
    @click="jumpTo(markerId(marker))"
  >
    {{ t('lifePlan.markers.show') }}
  </button>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { jumpTo, markerId } from '../../lib/planJump.js'

defineProps({
  marker: { type: String, required: true },
})

const { t } = useI18n()
</script>
