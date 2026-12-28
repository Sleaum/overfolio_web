<!--
  Courbes de « Évolution par type d'actif » (Flow et sa page) : une pastille par courbe affichée, qui sert aussi de
  légende (trait plein pour un type, en tirets pour un sous-type) ; un clic la retire, la dernière reste. À la suite, la
  liste « Ajouter un actif » : les types, puis les sous-types de chacun. Même allure que CurrencyPicker.vue.
  `lines` : toutes les courbes possibles (assetLines() de lib/assetLines.js, qui garde le choix).
-->
<template>
  <div class="flex flex-wrap items-center gap-2" role="group" :aria-label="t('assetLines.label')" data-testid="asset-lines">
    <button
      v-for="line in shown"
      :key="line.key"
      type="button"
      class="inline-flex h-8 items-center gap-2 rounded-full border border-line-strong px-3 text-sm font-medium text-ink transition-colors hover:bg-wash disabled:cursor-not-allowed"
      :disabled="shown.length === 1"
      :aria-label="shown.length === 1 ? undefined : t('assetLines.remove', { name: line.label })"
      :title="shown.length === 1 ? t('assetLines.keepOne') : line.sub ? line.type : undefined"
      :data-testid="`line-${line.key}`"
      @click="toggleLine(line.key, lines)"
    >
      <span class="w-4 shrink-0 border-t-[3px]" :class="line.sub ? 'border-dashed' : 'border-solid'" :style="{ borderColor: seriesColor(line.color) }" aria-hidden="true"></span>
      {{ line.label }}
      <span v-if="shown.length > 1" class="text-ink-3" aria-hidden="true">×</span>
    </button>
    <label v-if="types.length || groups.length" class="relative inline-flex max-w-full">
      <span class="sr-only">{{ t('assetLines.add') }}</span>
      <select
        class="h-8 max-w-full appearance-none rounded-full border border-dashed border-line-strong bg-paper pl-3 pr-8 text-sm text-ink-2 hover:text-ink"
        :value="''"
        data-testid="line-add"
        @change="add"
      >
        <option value="">{{ t('assetLines.add') }}</option>
        <optgroup v-if="types.length" :label="t('assetLines.types')">
          <option v-for="line in types" :key="line.key" :value="line.key">{{ line.label }}</option>
        </optgroup>
        <optgroup v-for="group in groups" :key="group.type" :label="t('assetLines.subtypes', { type: group.type })">
          <option v-for="line in group.lines" :key="line.key" :value="line.key">{{ line.label }}</option>
        </optgroup>
      </select>
      <svg viewBox="0 0 20 20" class="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M5 8l5 5 5-5" />
      </svg>
    </label>
    <button
      v-if="chosenLines"
      type="button"
      class="px-1 text-sm font-medium text-accent underline underline-offset-4 hover:text-accent-hover"
      data-testid="line-reset"
      @click="setChosenLines(null)"
    >
      {{ t('assetLines.reset') }}
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { chosenLines, selectedLines, setChosenLines, toggleLine } from '../../lib/assetLines.js'
import { seriesColor } from '../../lib/palette.js'

const props = defineProps({ lines: { type: Array, required: true } })
const { t } = useI18n()

const shown = computed(() => selectedLines(props.lines))
const others = computed(() => props.lines.filter((line) => !shown.value.includes(line)))
const types = computed(() => others.value.filter((line) => !line.sub))
const groups = computed(() =>
  [...new Set(props.lines.map((line) => line.type))]
    .map((type) => ({ type, lines: others.value.filter((line) => line.sub && line.type === type) }))
    .filter((group) => group.lines.length),
)

function add(event) {
  const key = event.target.value
  event.target.value = ''
  if (key) toggleLine(key, props.lines)
}
</script>
