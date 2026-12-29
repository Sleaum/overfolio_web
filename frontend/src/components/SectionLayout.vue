<!--
  Rubrique à menu (Charts, Plan, Macro, GoogleSheet…) : menu en colonne à gauche, page choisie à droite.
  Sur petit écran, le menu devient une rangée d'onglets au-dessus de la page, qui défile horizontalement ;
  l'onglet actif y est ramené au milieu à chaque changement de page.

  Props :
  - title : nom du menu (MENU_NAMES, toujours en anglais), affiché au-dessus des entrées et lu par les lecteurs d'écran ;
  - items : [{ key, to, title, beta?, children? }] ; beta : pastille « Bêta » à droite du titre ;
    l'icône de chaque entrée vient de sa clé (lib/menuIcons.js) ;
    children : sous-menu [{ key, to, title }], déplié sous l'entrée quand une de ses pages est ouverte (Explore) ; sur
    petit écran, une seconde rangée d'onglets ;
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
          <li v-for="item in items" :key="item.key" class="shrink-0">
            <router-link
              :to="item.to"
              :aria-current="isActive(item) ? (item.children ? 'true' : 'page') : undefined"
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
            <!-- Sous-menu de l'entrée ouverte, grand écran -->
            <ul v-if="item.children && isActive(item)" class="mb-2 ml-5 mt-1 hidden border-l border-line pl-2 lg:block" data-testid="submenu">
              <li v-for="child in item.children" :key="child.key">
                <router-link
                  :to="child.to"
                  :aria-current="child.to === route.path ? 'page' : undefined"
                  class="flex items-center gap-2.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-medium transition-colors"
                  :class="child.to === route.path ? 'bg-wash text-ink' : 'text-ink-2 hover:bg-wash hover:text-ink'"
                >
                  <MenuIcon v-if="MENU_ICONS[child.key]" :icon="MENU_ICONS[child.key]" class="h-4 w-4" />
                  {{ child.title }}
                </router-link>
              </li>
            </ul>
          </li>
        </ul>
        <!-- Le même sous-menu sur petit écran : une seconde rangée qui défile -->
        <ul v-if="submenu" ref="sublist" class="relative -mx-5 flex gap-4 overflow-x-auto border-b border-line px-5 pt-2 sm:-mx-8 sm:px-8 lg:hidden" data-testid="submenu-row">
          <li v-for="child in submenu" :key="child.key" class="shrink-0">
            <router-link
              :to="child.to"
              :aria-current="child.to === route.path ? 'page' : undefined"
              class="-mb-px block whitespace-nowrap border-b-2 pb-2 text-sm font-semibold"
              :class="child.to === route.path ? 'border-accent text-ink' : 'border-transparent text-ink-3 hover:text-ink'"
            >
              {{ child.title }}
            </router-link>
          </li>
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
  props.activeKey !== undefined ? props.activeKey : (props.items.find((item) => (item.children ?? [item]).some((page) => page.to === route.path))?.key ?? null),
)
const isActive = (item) => item.key === current.value
const submenu = computed(() => props.items.find(isActive)?.children ?? null)

const list = ref(null)
const sublist = ref(null)
async function revealActive() {
  await nextTick()
  for (const row of [list.value, sublist.value]) {
    const active = row?.querySelector('[aria-current]')
    if (!row || !active || row.scrollWidth <= row.clientWidth) continue
    row.scrollTo({ left: active.offsetLeft - row.clientWidth / 2 + active.offsetWidth / 2, behavior: 'smooth' })
  }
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
watch(() => route.path, revealActive)
</script>
