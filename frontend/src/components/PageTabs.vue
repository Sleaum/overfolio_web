<!--
  Onglets des pages réunies sous une même entrée d'un menu de gauche. Charts : PAGE_TABS de lib/charts/index.js, d'après
  la clé de la page (`page`) : Month review, Annual review, Taxes, Performance et Volatility ; Strategy et Envelopes.
  Explore : `tabs` et `title`, donnés par les layouts de Macro et de Resources (lib/explore.js). Chaque onglet est un
  lien vers l'adresse de sa page. Absents du PDF. Sur petit écran, la barre défile : l'onglet de la page est amené à
  l'écran ; sur grand écran, les onglets qui ne tiennent pas passent à la ligne.
-->
<template>
  <nav ref="bar" :aria-label="label" class="mb-6 flex gap-4 sm:gap-6 overflow-x-auto lg:flex-wrap lg:gap-y-2 border-b border-line" data-pdf-ignore data-testid="page-tabs">
    <router-link
      v-for="tab in list"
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
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { BETA_CLASSES } from '../lib/betaBadge.js'
import { PAGE_TABS, menuEntryFor } from '../lib/charts/index.js'

const { t } = useI18n()

const props = defineProps({
  page: { type: String, default: null }, // clé de la page affichée
  tabs: { type: Array, default: null }, // [{ key, to, title, beta? }] ; sinon ceux de Charts
  title: { type: String, default: null }, // nom de l'entrée du menu, avec `tabs`
})

const list = computed(() => props.tabs ?? PAGE_TABS.find((group) => group.some((tab) => tab.key === props.page)))
const label = computed(() => props.title ?? list.value.find((tab) => tab.key === menuEntryFor(props.page)).title)

const bar = ref(null)
function reveal() {
  const active = bar.value?.querySelector('[aria-current="page"]')
  // Seulement la barre, jamais la page (scrollIntoView déplacerait aussi la page)
  if (active) bar.value.scrollLeft = active.offsetLeft - bar.value.offsetLeft - (bar.value.clientWidth - active.offsetWidth) / 2
}
onMounted(reveal)
// Dans un layout (Explore), la barre reste montée d'un onglet à l'autre
watch(() => props.page, reveal, { flush: 'post' })
</script>
