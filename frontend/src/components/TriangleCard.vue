<!--
  Snapshot, sous les alertes du mois : triangle rendement, sécurité, liquidité de ce que tu détiens (lib/charts/triangle.js). Chaque famille
  de placements à sa place, les familles détenues en points pleins (taille selon le poids), ton barycentre en losange ;
  aucun montant affiché. En net, sur le patrimoine au choix : financier (par défaut), d'usage (lib/usageWealth.js) ou
  total ; choix proposé avec du patrimoine d'usage, gardé par le navigateur. Masquable pour tous
  (Visibility, identifiant `snapshot-triangle`).
-->
<template>
  <section
    v-if="triangle || usageSplit"
    aria-labelledby="titre-triangle"
    class="rounded-xl border border-line bg-paper p-4 shadow-soft sm:p-6"
    data-testid="snapshot-triangle"
  >
    <h2 id="titre-triangle" class="text-h3 text-ink">{{ t('triangle.title') }}</h2>
    <p class="mt-1 max-w-3xl text-sm text-ink-2">{{ t('triangle.lead') }}</p>
    <SegmentedControl
      v-if="usageSplit"
      class="mt-4"
      :model-value="scope"
      :options="scopeOptions"
      :label="t('usageWealth.title')"
      data-testid="triangle-scope"
      @update:model-value="setScope"
    />
    <div v-if="!triangle" class="mt-4 space-y-1 text-sm text-ink-2">
      <p>{{ t('triangle.empty') }}</p>
      <!-- Pourquoi : des biens qui perdent de la valeur (véhicules) ou des types non reconnus -->
      <p v-if="built.excluded.length">{{ t('triangle.excluded', { types: built.excluded.join(', ') }) }}</p>
      <p v-if="built.unknown.length">{{ t('triangle.unknown', { types: built.unknown.join(', ') }) }}</p>
    </div>
    <template v-else>
      <div class="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink">
        <label v-if="path.length" class="flex cursor-pointer items-center gap-2">
          <input v-model="showPath" type="checkbox" class="h-4 w-4 accent-accent" data-testid="triangle-show-path" />
          {{ t('triangle.showPath') }}
        </label>
        <label class="flex cursor-pointer items-center gap-2">
          <input v-model="showAll" type="checkbox" class="h-4 w-4 accent-accent" data-testid="triangle-show-all" />
          {{ t('triangle.showAll') }}
        </label>
      </div>
      <BaseChart class="mt-4" :option="chart" :height="480" :phone="{ option: trianglePhone }" :label="summary" />
      <p class="mt-2 font-semibold text-ink">
        {{ t(`triangle.barycenterLine${suffix}`, { parts: barycenterText(triangle.barycenter) }) }}
      </p>
      <p v-if="target" class="mt-1 text-sm text-ink" data-testid="triangle-moves">
        <WhenMark goal />{{ moves ? t('triangle.toTarget', { moves }) : t('triangle.onTarget') }}
      </p>
      <div class="mt-2 space-y-1 text-sm text-ink-2">
        <p v-if="triangle.excluded.length">{{ t('triangle.excluded', { types: triangle.excluded.join(', ') }) }}</p>
        <p v-if="triangle.unknown.length">{{ t('triangle.unknown', { types: triangle.unknown.join(', ') }) }}</p>
        <p v-if="triangle.dropped.length">{{ t('triangle.dropped', { families: triangle.dropped.join(', ') }) }}</p>
        <p>{{ t(`triangle.noteNet${suffix}`) }}</p>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from './charts/BaseChart.vue'
import WhenMark from './ui/WhenMark.vue'
import SegmentedControl from './ui/SegmentedControl.vue'
import { useTheme } from '../composables/useTheme.js'
import { barycenterText, buildTriangle, movesText, targetBarycenter, triangleOption, trianglePath, trianglePhone } from '../lib/charts/triangle.js'
import { chartInk } from '../lib/palette.js'
import { modelTarget } from '../lib/modelTarget.js'
import { readPreference, writePreference } from '../lib/preferences.js'
import { onlyUsage, usageSubtypes, withoutUsage } from '../lib/usageWealth.js'

const { t } = useI18n()
const theme = useTheme()

const props = defineProps({
  portfolio: { type: Object, required: true }, // table portfolio entière
  history: { type: Object, default: null }, // table history : l'évolution du barycentre
  asOf: { type: String, default: '' }, // date des positions (aaaa-mm-jj)
})

// Patrimoine placé dans le triangle ; sans patrimoine d'usage, les trois choix se valent : pas de sélecteur
const SCOPES = ['all', 'financial', 'usage']
const SUFFIXES = { all: 'All', financial: '', usage: 'Usage' } // fin des clés de texte de chaque choix
const saved = readPreference('triangleScope')
const chosen = ref(SCOPES.includes(saved) ? saved : 'financial')
const usageSplit = computed(() => onlyUsage(props.portfolio, usageSubtypes.value).rows.length > 0)
const scope = computed(() => (usageSplit.value ? chosen.value : 'financial'))
const suffix = computed(() => SUFFIXES[scope.value])
const scopeOptions = computed(() => [
  { value: 'all', label: t('performancePage.scope.all') },
  { value: 'financial', label: t('usageWealth.financial') },
  { value: 'usage', label: t('usageWealth.usage') },
])
function setScope(value) {
  chosen.value = value
  writePreference('triangleScope', value === 'financial' ? null : value)
}

const tracked = computed(() => {
  if (scope.value === 'usage') return onlyUsage(props.portfolio, usageSubtypes.value)
  return scope.value === 'all' ? props.portfolio : withoutUsage(props.portfolio, usageSubtypes.value)
})
const built = computed(() => buildTriangle(tracked.value, 'net'))
const triangle = computed(() => (built.value.empty ? null : built.value))
// La cible de Plan > Allocation ne porte que sur le patrimoine financier
const target = computed(() => (triangle.value && scope.value === 'financial' ? targetBarycenter(tracked.value, modelTarget.value) : null))
const moves = computed(() => (target.value ? movesText(triangle.value.barycenter, target.value) : ''))
const showPath = ref(true)
const showAll = ref(false)
// Les relevés passés, pour le même patrimoine que le triangle (les sous-types d'usage se lisent sur portfolio)
const path = computed(() => {
  const names = usageSubtypes.value
  if (!props.history) return []
  if (scope.value === 'all') return trianglePath(props.history, props.asOf)
  const part = scope.value === 'usage' ? onlyUsage : withoutUsage
  return trianglePath(part(props.history, names, props.portfolio), props.asOf)
})

// Couleurs du triangle et du barycentre : suivent le mode clair / sombre
const chart = computed(() => (triangle.value ? triangleOption(triangle.value, chartInk(theme.isDark.value ? 'dark' : 'light'), {
        shareKey: `triangle.share${suffix.value}`,
        showAll: showAll.value,
        target: target.value,
        path: showPath.value ? path.value : [],
      }) : {}))
const summary = computed(() =>
  triangle.value
    ? t('triangle.a11y', {
        count: triangle.value.points.filter((point) => point.held).length,
        parts: barycenterText(triangle.value.barycenter),
      })
    : '',
)
</script>
