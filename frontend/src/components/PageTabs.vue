<!--
  Onglets des pages réunies sous une même entrée du menu de Charts (PAGE_TABS de lib/charts/index.js) : Month review,
  Annual review, Taxes, Performance et Volatility ; Strategy et Envelopes. Chaque onglet est un lien vers l'adresse de sa page. Absents
  du PDF. Sur téléphone, la barre défile : l'onglet de la page est amené à l'écran.
-->
<template>
  <nav ref="bar" :aria-label="entry.title" class="mb-6 flex gap-4 sm:gap-6 overflow-x-auto border-b border-line" data-pdf-ignore data-testid="page-tabs">
    <router-link
      v-for="tab in tabs"
      :key="tab.key"
      :to="tab.to"
      :aria-current="tab.key === page ? 'page' : undefined"
      class="-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 pb-2 text-sm font-semibold"
      :class="tab.key === page ? 'border-accent text-ink' : 'border-transparent text-ink-3 hover:text-ink'"
    >
      {{ tab.title }}
      <span v-if="tab.beta" :class="BETA_CLASSES">{{ t('nav.beta') }}</span>
    </router-link>
  </nav>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { BETA_CLASSES } from '../lib/betaBadge.js'
import { PAGE_TABS, menuEntryFor } from '../lib/charts/index.js'

const { t } = useI18n()

const props = defineProps({
  page: { type: String, required: true }, // clé de la page affichée
})

const tabs = computed(() => PAGE_TABS.find((group) => group.some((tab) => tab.key === props.page)))
const entry = computed(() => tabs.value.find((tab) => tab.key === menuEntryFor(props.page))) // nom de l'entrée du menu

const bar = ref(null)
onMounted(() => {
  const active = bar.value?.querySelector('[aria-current="page"]')
  // Seulement la barre, jamais la page (scrollIntoView déplacerait aussi la page)
  if (active) bar.value.scrollLeft = active.offsetLeft - bar.value.offsetLeft - (bar.value.clientWidth - active.offsetWidth) / 2
})
</script>
