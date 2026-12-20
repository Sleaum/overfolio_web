<!--
  Pages Simulation, Models, Macro et Resources de la rubrique Visibility (/visibility/simulation, /visibility/models,
  /visibility/macro, /visibility/resources, views/VisibilityLayout.vue) : propriétaire du site seulement, comme sa page Charts
  (components/VisibilityEditor.vue).
  route.meta.visibility dit laquelle : chaque graphique des pages de Simulation ou de Models, ou chaque rubrique
  (livres, vidéos, plateformes, logiciels, sites) des pages de Resources (catalogues : lib/chartCatalog.js).
  Un élément masqué disparaît pour tous, propriétaire et visiteurs de Resources compris.
  Garde du routeur : lib/access.js ; le serveur refuse de toute façon les autres comptes (403 owner_required).
-->
<template>
  <VisibilityEditor
    :key="kind"
    :title="t(`pages.${page.titleKey}`)"
    :intro="t(`chartVisibility.intro_${kind}`)"
    :groups="groups"
    :count-key="page.countKey"
    :count-none-key="`${page.countKey}None`"
    :testid="`owner-${kind}`"
  />
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import VisibilityEditor from '../components/VisibilityEditor.vue'
import { MACRO_CATALOG, MODELS_CATALOG, RESOURCES_CATALOG, SIMULATION_CATALOG } from '../lib/chartCatalog.js'

const { t } = useI18n()
const route = useRoute()

const PAGES = {
  simulation: { catalog: SIMULATION_CATALOG, titleKey: 'ownerSimulation', countKey: 'chartVisibility.count' },
  models: { catalog: MODELS_CATALOG, titleKey: 'ownerModels', countKey: 'chartVisibility.count' },
  macro: { catalog: MACRO_CATALOG, titleKey: 'ownerMacro', countKey: 'chartVisibility.count' },
  resources: { catalog: RESOURCES_CATALOG, titleKey: 'ownerResources', countKey: 'chartVisibility.sectionCount' },
}

const kind = computed(() => String(route.meta.visibility))
const page = computed(() => PAGES[kind.value])
// Titres lus dans la langue active (getters du catalogue)
const groups = computed(() =>
  page.value.catalog.map((item) => ({
    key: item.key,
    title: item.title,
    items: item.charts.map((chart) => ({ id: chart.id, title: chart.title })),
  })),
)
</script>
