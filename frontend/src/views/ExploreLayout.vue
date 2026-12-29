<!--
  Pages /explore de la rubrique Explore : Allocation, en trois onglets (components/PageTabs.vue) : Classic
  (/explore/classic, les portefeuilles modèles ; /explore y mène), Legends (/explore/legends, les investisseurs
  légendaires) et Compare (/explore/compare, ton patrimoine face aux deux). Menu commun à gauche (lib/explore.js, components/SectionLayout.vue). Contenu plus large que Macro et
  Resources : le tableau de Classic a besoin de place à côté du menu.
-->
<template>
  <SectionLayout :title="MENU_NAMES.explore" :items="EXPLORE_MENU" active-key="allocation" :width="WIDTH">
    <PageTabs :page="page" :tabs="ALLOCATION_TABS" :title="MENU_NAMES.allocation" />
    <router-view />
  </SectionLayout>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PageTabs from '../components/PageTabs.vue'
import SectionLayout from '../components/SectionLayout.vue'
import { MENU_NAMES } from '../i18n/menu.js'
import { ALLOCATION_TABS, EXPLORE_MENU, EXPLORE_WIDTH } from '../lib/explore.js'

const WIDTH = { column: EXPLORE_WIDTH.column, content: 'mx-auto w-full max-w-[88rem] px-5 sm:px-8' }

const route = useRoute()
const page = computed(() => ALLOCATION_TABS.find((tab) => tab.to === route.path)?.key ?? null)
</script>
