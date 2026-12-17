<!--
  Rubrique « Visibility » (/visibility) : propriétaire du site seulement (menu du compte, sous « Admin »). Menu à gauche
  (Charts, Simulation, Models, Resources : noms des rubriques, toujours en anglais), page choisie à droite :
  ce que le site affiche ou masque pour tous, dans chaque rubrique (components/VisibilityEditor.vue).
  /visibility ouvre Charts. Menu, onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.visibility" :items="MENU" :width="WIDTH" />
</template>

<script setup>
import SectionLayout from '../components/SectionLayout.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { VISIBILITY_KINDS, VISIBILITY_PATH } from '../lib/access.js'

const WIDTH = { column: 'lg:w-48', content: 'page-container' }

const MENU = VISIBILITY_KINDS.map((key) => ({ key, to: `${VISIBILITY_PATH}/${key}`, title: MENU_NAMES[key] }))
</script>
