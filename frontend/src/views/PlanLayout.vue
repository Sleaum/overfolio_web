<!--
  Rubrique « Plan » (/plan) : en tête du menu de gauche, « Your plan » (views/PlanInputsPage.vue), la seule page où l'on
  saisit ; puis quatre pages, une question chacune (lib/planMenu.js) : Projection, Risk, FIRE, Estate. Sur ces
  pages, sauf FIRE et Estate (du texte seul), la synthèse du plan reste sous le menu (components/plan/PlanSummary.vue). Dans la page : la question, les
  onglets des méthodes si la page en a plusieurs (components/plan/MethodTabs.vue), puis la méthode choisie. Un
  changement s'annule depuis chacune de ces pages (components/plan/PlanUndo.vue). Dans le PDF du site, la synthèse est remplacée par une ligne par groupe (PlanPrint.vue).
  En haut du menu, le choix valeur d'aujourd'hui / courante des montants projetés (components/plan/PlanUnitToggle.vue).
  Tout part de ton patrimoine financier net (lib/plan.js).
  Contenu plus large que les autres pages : les tableaux ont besoin de place à côté du menu.
  Menu, onglets sur mobile et largeurs : components/SectionLayout.vue.
-->
<template>
  <SectionLayout :title="MENU_NAMES.plan" :items="items" :active-key="activeKey" :width="WIDTH">
    <template #above-menu>
      <PlanUnitToggle v-if="!page?.guide" :applies="inputs || Boolean(route.meta.units)" />
    </template>
    <template #below-menu>
      <PlanSummary v-if="page && !page.guide" />
    </template>
    <header class="mb-6 max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t(`planPages.${activeKey}.question`) }}</h1>
      <p v-if="!page?.guide" class="mt-3 text-lead text-ink-2">{{ t(`planPages.${activeKey}.lead`) }}</p>
    </header>
    <PlanPrint />
    <ProjectionCompare v-if="activeKey === 'projection'" class="mb-8" />
    <MethodTabs v-if="page && page.methods.length > 1" class="mb-8" :methods="page.methods" :label="t('planPages.methods')" />
    <router-view />
    <PlanUndo v-if="!page?.guide" />
  </SectionLayout>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import SectionLayout from '../components/SectionLayout.vue'
import MethodTabs from '../components/plan/MethodTabs.vue'
import PlanPrint from '../components/plan/PlanPrint.vue'
import PlanUndo from '../components/plan/PlanUndo.vue'
import PlanUnitToggle from '../components/plan/PlanUnitToggle.vue'
import PlanSummary from '../components/plan/PlanSummary.vue'
import ProjectionCompare from '../components/plan/ProjectionCompare.vue'
import { createPlan } from '../composables/usePlan.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { PLAN_INPUTS_PATH } from '../lib/planForm.js'
import { PLAN_PAGES } from '../lib/planMenu.js'

const WIDTH = { column: 'lg:w-64', content: 'mx-auto w-full max-w-[88rem] px-5 sm:px-8' }

const { t } = useI18n()
const route = useRoute()
const items = [{ key: 'inputs', to: PLAN_INPUTS_PATH, title: MENU_NAMES.yourPlan }, ...PLAN_PAGES]
const inputs = computed(() => route.meta.page === 'inputs')
const page = computed(() => (inputs.value ? null : (PLAN_PAGES.find((item) => item.key === route.meta.page) ?? PLAN_PAGES[0])))
const activeKey = computed(() => page.value?.key ?? 'inputs')
createPlan()
</script>
