<!--
  Pages « Resources » (/resources) de la rubrique Explore : menu des actifs à gauche (lib/resources.js), page choisie à droite.
  /resources ouvre General. Noms des entrées toujours en anglais (i18n/menu.js).
  Menu commun (lib/explore.js), onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.explore" :items="EXPLORE_MENU" :width="EXPLORE_WIDTH" />
</template>

<script setup>
import SectionLayout from '../components/SectionLayout.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { EXPLORE_MENU, EXPLORE_WIDTH } from '../lib/explore.js'
</script>
