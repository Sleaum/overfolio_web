<!--
  Models > Target : triangle rendement, sécurité, liquidité de ce que tu détiens (lib/charts/triangle.js). Chaque famille
  de placements à sa place, les familles détenues en points pleins (taille selon le poids), ton barycentre en losange ;
  aucun montant affiché. Brut ou net selon le bouton Brut / Net, comme le reste de la page. Masquable pour tous
  (Visibility, identifiant d'origine `snapshot-triangle` gardé : le bloc était sur Snapshot, un choix déjà fait reste).
-->
<template>
  <section
    v-if="triangle"
    aria-labelledby="titre-triangle"
    class="rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6"
    data-testid="target-triangle"
  >
    <h2 id="titre-triangle" class="text-h3 text-ink">{{ t('triangle.title') }}</h2>
    <p class="mt-1 max-w-3xl text-sm text-ink-2">{{ t('triangle.lead') }}</p>
    <BaseChart class="mt-4" :option="chart" :height="480" :phone="{ option: trianglePhone }" :label="summary" />
    <p class="mt-2 font-semibold text-ink">
      {{ t('triangle.barycenterLine', { parts: barycenterText(triangle.barycenter) }) }}
    </p>
    <div class="mt-2 space-y-1 text-sm text-ink-2">
      <p v-if="triangle.excluded.length">{{ t('triangle.excluded', { types: triangle.excluded.join(', ') }) }}</p>
      <p v-if="triangle.unknown.length">{{ t('triangle.unknown', { types: triangle.unknown.join(', ') }) }}</p>
      <p v-if="triangle.dropped.length">{{ t('triangle.dropped', { families: triangle.dropped.join(', ') }) }}</p>
      <p>{{ note }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from './charts/BaseChart.vue'
import { useTheme } from '../composables/useTheme.js'
import { amountMode } from '../lib/amounts.js'
import { barycenterText, buildTriangle, triangleOption, trianglePhone } from '../lib/charts/triangle.js'
import { chartInk } from '../lib/palette.js'

const { t } = useI18n()
const theme = useTheme()

const props = defineProps({
  portfolio: { type: Object, required: true }, // table portfolio, déjà lue par la page
})

const triangle = computed(() => {
  const result = buildTriangle(props.portfolio, amountMode.value)
  return result.empty ? null : result
})
// Couleurs du triangle et du barycentre : suivent le mode clair / sombre
const chart = computed(() => (triangle.value ? triangleOption(triangle.value, chartInk(theme.isDark.value ? 'dark' : 'light')) : {}))
const note = computed(() => (amountMode.value === 'net' ? t('triangle.noteNet') : t('triangle.noteGross')))
const summary = computed(() =>
  triangle.value
    ? t('triangle.a11y', {
        count: triangle.value.points.filter((point) => point.held).length,
        parts: barycenterText(triangle.value.barycenter),
      })
    : '',
)
</script>
