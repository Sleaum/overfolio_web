<!--
  Rubrique « Graphiques » (Charts) : menu à gauche (les entrées de MENU dans lib/charts/index.js), page choisie à droite.
  /charts ouvre la première entrée. Adresses : /charts/flow, /charts/snapshot, /charts/strategy… et /charts/<slug> pour
  un graphique seul. L'entrée active est calculée par menuKeyFor : un graphique ouvert seul allume
  l'entrée de son groupe (Flow, Envelopes…).
  En haut du menu, le bouton Brut / Net choisit les montants des graphiques de Flow, Snapshot et Envelopes ; sur les
  autres pages, il laisse la place à une phrase qui dit pourquoi elles ne le suivent pas (AmountModeToggle.vue).
  Sous le menu, les chiffres clés de la page ouverte (SideFigures.vue, grand écran), puis « Financier ou usage » (UsageMenuSettings.vue, replié, ancre
  #patrimoine-usage), le choix que suivent Snapshot, Performance, Annual review et Month review.
  Mode démo (lib/demo.js) : la rubrique fournit le profil de démo à ses pages (provide DEMO_KEY), qui lisent alors sa
  feuille de démo (composables/useTable.js), et un bandeau le rappelle au-dessus (DemoBanner.vue).
  Menu, onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <div v-if="demoProfile" class="page-container pt-6 lg:pt-8">
    <DemoBanner :profile="demoProfile" />
  </div>
  <SectionLayout :title="MENU_NAMES.charts" :items="menu" :active-key="entryKey" :width="WIDTH">
    <template #above-menu><AmountModeToggle :page="activeKey ?? ''" /></template>
    <template #below-menu>
      <SideFigures />
      <UsageMenuSettings :page="activeKey ?? ''" />
    </template>
  </SectionLayout>
</template>

<script setup>
import { computed, provide } from 'vue'
import { useRoute } from 'vue-router'
import AmountModeToggle from '../components/AmountModeToggle.vue'
import DemoBanner from '../components/DemoBanner.vue'
import SectionLayout from '../components/SectionLayout.vue'
import SideFigures from '../components/SideFigures.vue'
import UsageMenuSettings from '../components/UsageMenuSettings.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { menuEntryFor, menuKeyFor, visibleMenu } from '../lib/charts/index.js'
import { DEMO_KEY, demoProfile } from '../lib/demo.js'

const WIDTH = { column: 'lg:w-56', content: 'page-container' }

const route = useRoute()
const activeKey = computed(() => menuKeyFor(route)) // la page ouverte
const entryKey = computed(() => menuEntryFor(activeKey.value)) // son entrée du menu (pages en onglets)
const menu = computed(() => visibleMenu()) // sans Budget s'il est masqué pour tous (rubrique Visibility)

provide(DEMO_KEY, demoProfile)
</script>
