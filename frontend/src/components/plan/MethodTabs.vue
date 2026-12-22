<!--
  Onglets des méthodes d'une page de la rubrique Plan (lib/planMenu.js) : Monte Carlo, Scenarios… sous Projection. Ce sont
  des liens : chaque méthode a son adresse. Sur petit écran, la rangée défile et l'onglet actif y est ramené au milieu.
  Props : `methods` : [{ key, to, title }] ; `label` : nom de la rangée pour les lecteurs d'écran.
-->
<template>
  <nav :aria-label="label" data-testid="plan-methods">
    <ul ref="list" class="relative -mx-5 flex gap-5 overflow-x-auto border-b border-line px-5 sm:-mx-8 sm:px-8 lg:mx-0 lg:px-0">
      <li v-for="method in methods" :key="method.key" class="shrink-0">
        <router-link
          :to="method.to"
          :aria-current="method.to === route.path ? 'page' : undefined"
          class="-mb-px block whitespace-nowrap border-b-2 py-2.5 text-[0.9375rem] font-medium transition-colors"
          :class="method.to === route.path ? 'border-accent text-ink' : 'border-transparent text-ink-2 hover:border-line-strong hover:text-ink'"
          >{{ method.title }}</router-link
        >
      </li>
    </ul>
  </nav>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

defineProps({
  methods: { type: Array, required: true },
  label: { type: String, required: true },
})

const route = useRoute()
const list = ref(null)
watch(
  () => route.path,
  async () => {
    await nextTick()
    const row = list.value
    const active = row?.querySelector('[aria-current="page"]')?.parentElement
    if (active) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2
  },
  { immediate: true, flush: 'post' },
)
</script>
