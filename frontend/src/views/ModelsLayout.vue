<!--
  Rubrique « Models » (/models) : menu à gauche, Target (/models/target, ta répartition cible et le plan pour
  l'atteindre), FIRE (/models/fire, ton indépendance financière), Estate (/models/estate, la transmission de ton
  patrimoine) et Classic (/models/classic, les portefeuilles modèles) ; page choisie à droite, sous le bandeau « Ton
  plan » (components/plan/PlanBar.vue), partagé avec Simulation. /models mène à Target. Noms des entrées toujours en
  anglais (i18n/menu.js). Tout est en net : ton patrimoine financier net (Estate : tout ton patrimoine net).
  Contenu plus large que les autres pages : le tableau de Classic a besoin de place à côté du menu.
  Menu, onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.models" :items="MENU" :width="WIDTH">
    <PlanBar class="mb-8" :units="route.name === 'ModelsTarget'" :trials="route.name !== 'ModelsEstate'" />
    <router-view />
  </SectionLayout>
</template>

<script setup>
import { useRoute } from 'vue-router'
import SectionLayout from '../components/SectionLayout.vue'
import PlanBar from '../components/plan/PlanBar.vue'
import { createPlan } from '../composables/usePlan.js'
import { MENU_NAMES } from '../i18n/menu.js'

const route = useRoute()
createPlan(() => route.name)

const WIDTH = { column: 'lg:w-48', content: 'mx-auto w-full max-w-[88rem] px-5 sm:px-8' }

const MENU = [
  { key: 'target', to: '/models/target', title: MENU_NAMES.target },
  { key: 'fire', to: '/models/fire', title: MENU_NAMES.fire },
  { key: 'estate', to: '/models/estate', title: MENU_NAMES.estate },
  { key: 'classic', to: '/models/classic', title: MENU_NAMES.classic },
]
</script>
