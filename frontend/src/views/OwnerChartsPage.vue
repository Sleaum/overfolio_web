<!--
  Page « Chart visibility » (/owner/charts) : propriétaire du site seulement. Chaque graphique de la rubrique Charts,
  page par page (catalogue : lib/chartCatalog.js), avec un interrupteur « affiché / masqué » (components/VisibilityEditor.vue).
  Un graphique masqué disparaît pour tous les comptes, propriétaire compris : de sa page, de sa page /charts/<slug>, du
  menu (Budget) et du PDF de tout le site. Enregistrement : PUT /api/owner/charts/.
  Garde du routeur : lib/access.js ; le serveur refuse de toute façon les autres comptes (403 owner_required).
-->
<template>
  <VisibilityEditor
    :title="t('pages.ownerCharts')"
    :intro="t('chartVisibility.intro')"
    :groups="groups"
    list-key="hiddenCharts"
    :save="saveHiddenCharts"
    count-key="chartVisibility.count"
    count-none-key="chartVisibility.countNone"
    testid="owner-charts"
  />
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import VisibilityEditor from '../components/VisibilityEditor.vue'
import { saveHiddenCharts } from '../lib/api.js'
import { CHART_CATALOG } from '../lib/chartCatalog.js'

const { t } = useI18n()

// Titres lus dans la langue active (getters du catalogue)
const groups = computed(() =>
  CHART_CATALOG.map((page) => ({ key: page.key, title: page.title, items: page.charts.map((chart) => ({ id: chart.id, title: chart.title })) })),
)
</script>
