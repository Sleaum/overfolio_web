<!--
  Rubrique « GoogleSheet » (/googlesheet) : menu à gauche, dans cet ordre : Connection (/googlesheet, brancher la
  feuille, Tout actualiser, voir les onglets), Monthly copy (/googlesheet/monthly-copy, recopier portfolio à la suite de
  history dans la feuille), Demo (/googlesheet/demo, essayer Charts avec une feuille de démo) et Tutorial
  (/googlesheet/tutorial, comment créer et remplir la feuille) ; page choisie à droite. Sous le menu, le suivi des étapes de la page Connection (ConnectionSteps.vue, par Teleport), puis les couleurs des
  types d'actifs, à choisir type par type (AssetColorSettings.vue) : elles servent à tous les graphiques du site. Noms des entrées toujours en anglais (i18n/menu.js). Contenu large : le tableau des onglets a besoin de place.
  Ouverte aux membres ; Tutorial et Demo à tous, même sans compte (lib/access.js). Menu, onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.sheet" :items="MENU" :width="WIDTH">
    <template #below-menu>
      <!-- Suivi des étapes de la page Connection (SourcePage.vue l'y envoie par Teleport) ; vide sur les autres pages -->
      <div :id="STEPS_SLOT" class="mt-6 empty:hidden"></div>
      <!-- Couleurs gardées sur le compte : pas pour un visiteur (Tutorial et Demo) -->
      <AssetColorSettings v-if="session.authenticated" />
    </template>
  </SectionLayout>
</template>

<script setup>
import AssetColorSettings from '../components/AssetColorSettings.vue'
import SectionLayout from '../components/SectionLayout.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { session } from '../lib/auth.js'
import { STEPS_SLOT } from '../lib/connectionSteps.js'
import { DEMO_PATH } from '../lib/demo.js'

// Colonne de 14 rem : la grille des teintes des couleurs des actifs y tient
const WIDTH = { column: 'lg:w-56', content: 'mx-auto w-full max-w-[88rem] px-5 sm:px-8' }

// Ordre du menu : Connection, Monthly copy, Demo, Tutorial
const MENU = [
  { key: 'connection', to: '/googlesheet', title: MENU_NAMES.connection },
  { key: 'monthlyCopy', to: '/googlesheet/monthly-copy', title: MENU_NAMES.monthlyCopy },
  { key: 'demo', to: DEMO_PATH, title: MENU_NAMES.demo },
  { key: 'tutorial', to: '/googlesheet/tutorial', title: MENU_NAMES.tutorial },
]
</script>
