<!--
  Pages « Resources » (/resources) de la rubrique Explore : menu à gauche, un onglet par actif (lib/resources.js) en haut de la page.
  /resources ouvre General. Noms des entrées toujours en anglais (i18n/menu.js).
  Menu commun (lib/explore.js), onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.explore" :items="EXPLORE_MENU" active-key="resources" :width="EXPLORE_WIDTH">
    <PageTabs :page="page" :tabs="RESOURCE_TABS" :title="MENU_NAMES.resources" />
    <router-view />
  </SectionLayout>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PageTabs from '../components/PageTabs.vue'
import SectionLayout from '../components/SectionLayout.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { EXPLORE_MENU, EXPLORE_WIDTH, RESOURCE_TABS } from '../lib/explore.js'

const route = useRoute()
const page = computed(() => RESOURCE_TABS.find((tab) => tab.to === route.path)?.key ?? null)
</script>
