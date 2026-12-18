<!--
  Page « Volatilité » (/charts/volatility) : la variation du prix de chaque placement sur les périodes choisies (1 mois, 3 mois
  et 1 an par défaut), comme la page « Portfolio Volatility » de l'ancien rapport Data Studio. Un graphique par période :
  on en ajoute ou on en retire avec WindowsPicker.vue (lib/volatilityWindows.js). Calculs : lib/charts/volatility.js.
  En bas : tableau de corrélation entre les placements (lib/charts/correlation.js). La frontière avec un actif
  diversifiant est dans Simulation > Parametric, à côté de la frontière efficiente.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.volatility') }}</h1>
      <p class="mt-3 text-lead text-ink-2">
        {{ t('volatilityPage.lead', { currency: currencyLabel() }) }}
      </p>
    </header>

    <WindowsPicker class="mt-6" :store="volatilityWindows" :format="periodLabel" unit="months" testid="volatility-windows" />

    <!-- Un graphique par période, puis en bas la corrélation entre tes placements -->
    <ChartGroup class="mt-8" :charts="charts" />

    <p class="mt-12 max-w-2xl border-t border-line pt-6 text-ink-2">
      {{ t('volatilityPage.footer') }}
    </p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import ChartGroup from '../components/charts/ChartGroup.vue'
import WindowsPicker from '../components/charts/WindowsPicker.vue'
import { periodLabel } from '../lib/charts/volatility.js'
import { volatilityWindows } from '../lib/volatilityWindows.js'
import { VOLATILITY_BOTTOM, volatilityChartList } from '../lib/charts/index.js'
import { currencyLabel } from '../lib/format.js'

const { t } = useI18n()

// Un graphique par période choisie : en ajouter ou en retirer met la page à jour (la table n'est pas rechargée)
const charts = computed(() => [...volatilityChartList(), ...VOLATILITY_BOTTOM])
</script>
