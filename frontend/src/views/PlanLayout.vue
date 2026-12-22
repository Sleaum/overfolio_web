<!--
  Rubrique « Plan » (/plan) : cinq pages dans le menu de gauche, une question chacune (lib/planMenu.js) : Allocation,
  Projection, Risk, FIRE, Estate. De haut en bas, toujours dans le même ordre : la question, le bandeau « Ton plan »
  (components/plan/PlanBar.vue : les huit valeurs partagées par toutes les pages), les onglets des méthodes si la page en a
  plusieurs (components/plan/MethodTabs.vue), puis la méthode choisie. Un essai vaut pour la page et toutes ses méthodes.
  Tout part de ton patrimoine financier net (lib/plan.js), sauf Estate : on transmet aussi sa résidence.
  Contenu plus large que les autres pages : le tableau de Classic a besoin de place à côté du menu.
  Menu, onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.plan" :items="PLAN_PAGES" :active-key="page.key" :width="WIDTH">
    <header class="mb-6 max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t(`planPages.${page.key}.question`) }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t(`planPages.${page.key}.lead`) }}</p>
    </header>
    <PlanBar class="mb-8" :units="Boolean(route.meta.units)" :trials="page.trials" />
    <MethodTabs v-if="page.methods.length > 1" class="mb-8" :methods="page.methods" :label="t('planPages.methods')" />
    <router-view />
  </SectionLayout>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import SectionLayout from '../components/SectionLayout.vue'
import MethodTabs from '../components/plan/MethodTabs.vue'
import PlanBar from '../components/plan/PlanBar.vue'
import { createPlan } from '../composables/usePlan.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { PLAN_PAGES } from '../lib/planMenu.js'

const WIDTH = { column: 'lg:w-48', content: 'mx-auto w-full max-w-[88rem] px-5 sm:px-8' }

const { t } = useI18n()
const route = useRoute()
const page = computed(() => PLAN_PAGES.find((item) => item.key === route.meta.page) ?? PLAN_PAGES[0])
createPlan(() => page.value.key)
</script>
