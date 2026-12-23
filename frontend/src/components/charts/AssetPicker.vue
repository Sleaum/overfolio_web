<!--
  Choix des actifs de « Patrimoine par devise », sous celui des devises (CurrencyPicker.vue, même allure) : une pastille
  à bascule par actif (aria-pressed), avec un trait de la couleur de sa courbe. Le choix est enregistré sur le profil
  (lib/chartAssets.js). C'est ici que les prix sont demandés (lib/assetPrices.js), pour la devise principale `currency`
  et depuis `from`, le premier relevé du graphique.
-->
<template>
  <div class="flex flex-wrap items-center gap-2" role="group" :aria-label="t('assetPicker.label')" data-testid="asset-picker">
    <span class="text-sm text-ink-2">{{ t('assetPicker.label') }}</span>
    <button
      v-for="id in ASSET_IDS"
      :key="id"
      type="button"
      class="inline-flex h-8 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors"
      :class="chartAssets.includes(id) ? 'border-accent bg-accent-wash text-accent' : 'border-line-strong text-ink-2 hover:bg-wash hover:text-ink'"
      :aria-pressed="chartAssets.includes(id)"
      :data-testid="`asset-${id}`"
      @click="toggleChartAsset(id)"
    >
      <span class="h-[3px] w-3.5 shrink-0 rounded-full" :style="{ backgroundColor: seriesColor(ASSET_LINES[id].color) }" aria-hidden="true"></span>
      {{ assetName(id) }}
    </button>
    <span v-if="assetPricesLoading" class="text-sm text-ink-3" role="status">{{ t('assetPicker.loading') }}</span>
    <span v-if="chartAssetsError" role="alert" class="text-sm text-danger">{{ chartAssetsError }}</span>
  </div>
</template>

<script setup>
import { watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { assetPricesLoading, loadAssetPrices } from '../../lib/assetPrices.js'
import { ASSET_IDS, assetName, chartAssets, chartAssetsError, toggleChartAsset } from '../../lib/chartAssets.js'
import { ASSET_LINES, seriesColor } from '../../lib/palette.js'

const props = defineProps({
  currency: { type: String, required: true },
  from: { type: String, required: true }, // AAAA-MM-JJ
})

const { t } = useI18n()

watch(
  () => [props.currency, props.from, chartAssets.value.join(',')],
  () => loadAssetPrices({ ids: chartAssets.value, currency: props.currency, from: props.from }),
  { immediate: true },
)
</script>
