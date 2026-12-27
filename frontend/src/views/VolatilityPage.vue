<!--
  Page « Volatilité » (/charts/volatility), onglet de Performance : la variation du prix de chaque placement sur les périodes choisies (1 mois, 3 mois
  et 1 an par défaut), comme la page « Portfolio Volatility » de l'ancien rapport Data Studio. Un graphique par période :
  on en ajoute ou on en retire avec WindowsPicker.vue (lib/volatilityWindows.js). Calculs : lib/charts/volatility.js.
  En bas : tableau de corrélation entre les placements (lib/charts/correlation.js). La frontière avec un actif
  diversifiant est dans Risk > Parametric, à côté de la frontière efficiente.
  En tête : chiffres clés (components/KeyFigures.vue, volatilityFigures) : la variation pondérée de chaque période.
-->
<template>
  <div>
    <PageTabs page="volatility" />
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.volatility') }}</h1>
      <p class="mt-3 text-lead text-ink-2">
        {{ t('volatilityPage.lead', { currency: currencyLabel() }) }}
      </p>
    </header>

    <WindowsPicker class="mt-6" :store="volatilityWindows" :format="periodLabel" unit="months" testid="volatility-windows" />

    <!-- Chiffres clés : la variation pondérée du prix de tes placements cotés, période par période (4 au plus) -->
    <KeyFigures
      class="mt-8"
      :class="inMenuClass"
      :title="t('volatilityPage.figures.title')"
      :lead="t('volatilityPage.figures.lead')"
      :items="figures"
      title-id="titre-chiffres-volatilite"
      testid="volatility-figures"
    />

    <!-- Un graphique par période, puis en bas l'écart de chaque placement à sa moyenne et la corrélation -->
    <ChartGroup ref="group" class="mt-8" :charts="charts" />

    <p class="mt-12 max-w-2xl border-t border-line pt-6 text-ink-2">
      {{ t('volatilityPage.footer') }}
    </p>
  </div>
</template>

<script setup>
import { inMenuClass, sideRow, useSideFigures } from '../lib/sideFigures.js'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ChartGroup from '../components/charts/ChartGroup.vue'
import KeyFigures from '../components/KeyFigures.vue'
import PageTabs from '../components/PageTabs.vue'
import WindowsPicker from '../components/charts/WindowsPicker.vue'
import { periodLabel, volatilityFigures } from '../lib/charts/volatility.js'
import { volatilityMonths, volatilityWindows } from '../lib/volatilityWindows.js'
import { VOLATILITY_BOTTOM, volatilityChartList } from '../lib/charts/index.js'
import { currencyLabel } from '../lib/format.js'
import { signedPercent } from '../lib/charts/flowData.js'

const { t } = useI18n()

// Un graphique par période choisie : en ajouter ou en retirer met la page à jour (la table n'est pas rechargée)
const charts = computed(() => [...volatilityChartList(), ...VOLATILITY_BOTTOM])

// Chiffres clés : table history (mois prochain compris) déjà lue par les graphiques
const group = ref(null)
const figures = computed(() => {
  const history = group.value?.tableOf('history')?.data?.value
  return volatilityFigures(history, volatilityMonths.value.slice(0, 4)).map((f) => ({
    key: String(f.months),
    label: t('volatilityPage.figures.period', { period: periodLabel(f.months) }),
    value: signedPercent(f.weighted),
    negative: f.weighted < 0,
    hint: t('volatilityPage.figures.hint', {
      count: f.count,
      best: f.best.name,
      bestPct: signedPercent(f.best.pct),
      worst: f.worst.name,
      worstPct: signedPercent(f.worst.pct),
    }),
  }))
})

useSideFigures(() => ({ period: t('sideFigures.prices'), rows: figures.value.map((item) => sideRow(item)) }))
</script>
