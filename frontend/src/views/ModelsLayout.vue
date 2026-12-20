<!--
  Rubrique « Models » (/models) : menu à gauche, Target (/models/target, ta répartition cible et le plan pour
  l'atteindre), FIRE (/models/fire, ton indépendance financière), Estate (/models/estate, la transmission de ton
  patrimoine) et Classic (/models/classic, les portefeuilles modèles) ; page choisie à droite. /models mène à Target. Noms des entrées toujours en
  anglais (i18n/menu.js). En haut du menu, le bouton Brut / Net (le même choix que dans Charts, lib/amounts.js) ;
  FIRE et Estate sont toujours en net : une phrase le dit à sa place.
  Contenu plus large que les autres pages : le tableau de Classic a besoin de place à côté du menu.
  Menu, onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.models" :items="MENU" :width="WIDTH">
    <template #above-menu><AmountModeToggle :page="FIXED[route.name] ?? ''" /></template>
  </SectionLayout>
</template>

<script setup>
import AmountModeToggle from '../components/AmountModeToggle.vue'
import SectionLayout from '../components/SectionLayout.vue'
import { useRoute } from 'vue-router'
import { MENU_NAMES } from '../i18n/menu.js'

const route = useRoute()

// Pages toujours en net (FIXED_AMOUNT_PAGES de lib/amounts.js), par nom de route
const FIXED = { ModelsFire: 'fire', ModelsEstate: 'estate' }

const WIDTH = { column: 'lg:w-48', content: 'mx-auto w-full max-w-[88rem] px-5 sm:px-8' }

const MENU = [
  { key: 'target', to: '/models/target', title: MENU_NAMES.target },
  { key: 'fire', to: '/models/fire', title: MENU_NAMES.fire },
  { key: 'estate', to: '/models/estate', title: MENU_NAMES.estate },
  { key: 'classic', to: '/models/classic', title: MENU_NAMES.classic },
]
</script>
