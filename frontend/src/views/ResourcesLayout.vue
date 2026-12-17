<!--
  Rubrique « Resources » (/resources) : menu des actifs à gauche (lib/resources.js), page choisie à droite.
  /resources ouvre General. Noms des entrées toujours en anglais (i18n/menu.js).
  Menu, onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.resources" :items="items" :width="WIDTH" />
</template>

<script setup>
import { computed } from 'vue'
import SectionLayout from '../components/SectionLayout.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { visiblePages } from '../lib/hiddenPages.js'

const WIDTH = { column: 'lg:w-56', content: 'page-container' }

// Actifs de lib/resources.js, sans ceux que le propriétaire a masqués (page Page visibility)
const items = computed(() => visiblePages('resources'))
</script>
