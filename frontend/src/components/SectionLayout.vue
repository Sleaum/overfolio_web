<!--
  Rubrique à menu (Charts, Plan, Macro, GoogleSheet…) : menu en colonne à gauche, page choisie à droite.
  Sur petit écran, le menu devient une rangée d'onglets au-dessus de la page, qui défile horizontalement ;
  l'onglet actif y est ramené au milieu à chaque changement de page.

  Props :
  - title : nom du menu (MENU_NAMES, toujours en anglais), affiché au-dessus des entrées et lu par les lecteurs d'écran ;
  - items : [{ key, to, title, beta?, section?, sectionBeta? }] ; beta : pastille « Bêta » à droite du titre ;
    l'icône de chaque entrée vient de sa clé (lib/menuIcons.js) ;
    section : titre d'un groupe d'entrées, posé avant celle-ci ; sur mobile, un trait ; sectionBeta : pastille « Bêta » à côté de ce titre ;
  - activeKey : clé de l'entrée active, si la rubrique la calcule elle-même ; sans elle, l'entrée dont `to` est
    l'adresse de la page ;
  - width : { column, content } : classes de largeur de la colonne (« lg:w-56 ») et du conteneur
    (« page-container », ou une largeur propre à la rubrique).
  Colonne de gauche : collée en haut (sticky) seulement si elle tient dans la hauteur de l'écran (mesurée à chaque
  changement de taille, de l'écran ou de la colonne) ; sinon elle défile avec la page. Jamais de barre de défilement.
  Emplacements : above-menu (bouton Brut / Net de Charts, valeur d'aujourd'hui / courante de Plan), below-menu (couleurs des actifs dans GoogleSheet, patrimoine d'usage dans Charts), et le contenu (par défaut <router-view>).
-->
<template>
  <div class="lg:flex lg:items-start lg:gap-10 py-8 lg:py-12" :class="width.content">
    <!-- Collée en haut au défilement si elle tient dans l'écran ; plus haute (suivi des étapes de Connection et couleurs
         des actifs déroulées) : elle défile avec la page, sans barre de défilement à elle -->
    <aside ref="column" class="lg:shrink-0" :class="[width.column, fits ? 'lg:sticky lg:top-24' : '']">
      <slot name="above-menu" />
      <nav :aria-label="title">
        <p class="hidden px-3 text-xs font-semibold uppercase tracking-wide text-ink-3 lg:block">{{ title }}</p>
        <!-- relative : offsetLeft des onglets mesuré depuis la rangée, pour les ramener au milieu -->
        <ul ref="list" class="relative -mx-5 flex gap-2 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8 lg:mx-0 lg:mt-3 lg:flex-col lg:gap-1 lg:overflow-visible lg:p-0">
          <template v-for="item in items" :key="item.key">
            <li v-if="item.section" class="flex shrink-0 items-center lg:mt-4" data-testid="menu-section">
              <span class="h-6 w-px bg-line-strong lg:hidden" aria-hidden="true"></span>
              <span class="sr-only lg:not-sr-only lg:block lg:px-3 lg:text-xs lg:font-semibold lg:uppercase lg:tracking-wide lg:text-ink-3">{{ item.section }}</span>
              <span v-if="item.sectionBeta" class="ml-2 lg:-ml-1" :class="BETA_CLASSES">{{ t('nav.beta') }}</span>
            </li>
            <li class="shrink-0">
              <router-link
                :to="item.to"
                :aria-current="isActive(item) ? 'page' : undefined"
                class="flex items-center gap-3 whitespace-nowrap rounded-lg border px-3 py-2 text-[0.9375rem] font-medium transition-colors lg:border-transparent"
                :class="
                  isActive(item)
                    ? 'border-line-strong bg-wash text-ink lg:border-transparent'
                    : 'border-line text-ink-2 hover:bg-wash hover:text-ink'
                "
              >
                <span class="hidden h-5 w-1 rounded-full lg:block" :class="isActive(item) ? 'bg-accent' : 'bg-transparent'" aria-hidden="true" />
                <MenuIcon v-if="MENU_ICONS[item.key]" :icon="MENU_ICONS[item.key]" class="h-[1.125rem] w-[1.125rem]" />
                <span class="flex-1">{{ item.title }}</span>
                <span v-if="item.beta" :class="BETA_CLASSES">{{ t('nav.beta') }}</span>
              </router-link>
            </li>
          </template>
        </ul>
      </nav>
      <slot name="below-menu" />
    </aside>

    <div class="mt-6 min-w-0 flex-1 lg:mt-0">
      <slot><router-view /></slot>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import MenuIcon from './MenuIcon.vue'
import { BETA_CLASSES } from '../lib/betaBadge.js'
import { MENU_ICONS } from '../lib/menuIcons.js'

const { t } = useI18n()

const props = defineProps({
  title: { type: String, required: true },
  items: { type: Array, required: true },
  // Absente : on compare les adresses. Donnée, même null (aucune entrée active), elle décide seule.
  activeKey: { type: String, default: undefined },
  width: { type: Object, required: true },
})

const route = useRoute()
const current = computed(() =>
  props.activeKey !== undefined ? props.activeKey : (props.items.find((item) => item.to === route.path)?.key ?? null),
)
const isActive = (item) => item.key === current.value

const list = ref(null)
async function revealActive() {
  await nextTick()
  const row = list.value
  const active = row?.querySelector('[aria-current="page"]')
  if (!row || !active || row.scrollWidth <= row.clientWidth) return
  row.scrollTo({ left: active.offsetLeft - row.clientWidth / 2 + active.offsetWidth / 2, behavior: 'smooth' })
}
onMounted(revealActive)

// Colonne collée en haut seulement si elle tient sous l'en-tête (top-24 = 6 rem), avec une marge en bas
const column = ref(null)
const fits = ref(true)
const STICKY_TOP = 96
const BOTTOM_GAP = 16
function measure() {
  if (!column.value || typeof window === 'undefined') return
  fits.value = column.value.offsetHeight <= window.innerHeight - STICKY_TOP - BOTTOM_GAP
}
let observer = null
onMounted(() => {
  measure()
  window.addEventListener('resize', measure)
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(measure)
    observer.observe(column.value)
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', measure)
  observer?.disconnect()
})
watch(current, revealActive)
</script>
