<!--
  Pages /explore de la rubrique Explore : Allocation (/explore/classic, les portefeuilles modèles ; /explore y mène), menu
  commun à gauche (lib/explore.js, components/SectionLayout.vue). Contenu plus large que Macro et Resources : le
  tableau d'Allocation a besoin de place à côté du menu.
-->
<template>
  <SectionLayout :title="MENU_NAMES.explore" :items="EXPLORE_MENU" :width="WIDTH" />
</template>

<script setup>
import SectionLayout from '../components/SectionLayout.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { EXPLORE_MENU, EXPLORE_WIDTH } from '../lib/explore.js'

const WIDTH = { column: EXPLORE_WIDTH.column, content: 'mx-auto w-full max-w-[88rem] px-5 sm:px-8' }
</script>
