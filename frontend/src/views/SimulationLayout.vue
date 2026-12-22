<!--
  Rubrique « Simulation » (/simulation) : menu des méthodes à gauche (lib/simulationMenu.js), page choisie à droite, sous
  le bandeau « Ton plan » (components/plan/PlanBar.vue), partagé avec Models. /simulation ouvre Monte Carlo. Une méthode
  encore en préparation porte la mention « bientôt » et ouvre sa présentation (SimulationMethodPage.vue).
  Tout part de ton patrimoine financier net (lib/plan.js) : pas de bouton Brut / Net ici.
  Contenu aussi large que la rubrique Models. Menu, onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.simulation" :items="items" :width="WIDTH">
    <PlanBar class="mb-8" :units="PROJECTIONS.includes(route.name)" />
    <router-view />
  </SectionLayout>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import SectionLayout from '../components/SectionLayout.vue'
import PlanBar from '../components/plan/PlanBar.vue'
import { createPlan } from '../composables/usePlan.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { SIMULATION_MENU } from '../lib/simulationMenu.js'

const WIDTH = { column: 'lg:w-52', content: 'mx-auto w-full max-w-[88rem] px-5 sm:px-8' }
// Pages qui projettent ton patrimoine, en monnaie d'aujourd'hui ou courante, par nom de route
const PROJECTIONS = ['Simulation', 'Simulation-scenarios', 'Simulation-bootstrap', 'Simulation-regimes', 'Simulation-macro']

const { t } = useI18n()
const route = useRoute()
createPlan(() => route.name)
const items = computed(() =>
  SIMULATION_MENU.map((item) => ({ ...item, badge: item.ready ? '' : t('simulationLayout.soon') })),
)
</script>
