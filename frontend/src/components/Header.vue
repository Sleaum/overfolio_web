<!--
  En-tête fixe : à gauche, logo-texte (vers la page de présentation) et date des positions de la table portfolio
  (lib/portfolioDate.js), suivie du bouton « Actualiser » si elle est plus ancienne que le jour (relit le GoogleSheet en base, sur place) ; menu à droite, puis, tout à droite, le bouton du compte (AccountMenu.vue) : « Connexion »
  ou la photo du compte. Il ouvre le menu des réglages : devise, langue, mode sombre, Privacy, PDF de tout le site
  (AccountSettings.vue), et Se connecter / Se déconnecter.
  Mobile : bouton burger accessible (clavier, aria-expanded, libellé qui change, Échap, fermeture au clic extérieur).
  Plan et Explore (Macro et Resources, lib/explore.js) portent la mention « Bêta » (`beta` de LINKS) : en exposant dans le menu de
  l'ordinateur (sans largeur en plus), à côté du nom dans le menu mobile. Pendant la démo de Charts (lib/demo.js), ces
  quatre rubriques sont fermées : grisées, sans lien, avec la raison (au survol, et lue par les lecteurs d'écran).
  Le menu de l'ordinateur (Sheet, Charts, Plan, Explore) n'apparaît qu'à partir de 1024 px ; en dessous, il est
  dans le menu burger. Sous 640 px, le compte et ses réglages passent aussi dans le menu burger. Le bouton Connexion ne
  garde que son icône entre 1024 et 1280 px (place du menu) ; la date des positions est cachée sous 400 px.
-->
<template>
  <header
    ref="root"
    class="fixed inset-x-0 top-0 z-40 border-b border-line bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/85"
  >
    <div class="page-container flex h-16 items-center justify-between">
      <div class="flex min-w-0 items-center gap-1 sm:gap-2">
        <router-link
          to="/"
          class="flex shrink-0 items-center gap-2 rounded-md font-logo text-xl text-ink"
          :aria-label="t('app.home')"
        >
          <img :src="LOGO" alt="" class="h-7 w-7" />
          <!-- En minuscules : avec Major Mono Display, un « O » majuscule prend un autre dessin que « verfolio » -->
          <span class="relative font-bold">
            overfolio
            <!-- Numéro de la PR en ligne : même pastille que « Bêta », en exposant au-dessus de la fin du nom -->
            <span v-if="PR_NUMBER" :class="['pointer-events-none absolute -top-2.5 right-0 whitespace-nowrap font-sans', BETA_CLASSES]" data-testid="header-version">
              {{ t('nav.version', { number: PR_NUMBER }) }}
            </span>
          </span>
        </router-link>
        <!-- Date des positions (table portfolio, lib/portfolioDate.js) ; rien tant qu'elle n'est pas connue -->
        <time
          v-if="portfolioDate"
          :datetime="portfolioDate"
          :title="t('nav.portfolioDate')"
          class="ml-1 hidden whitespace-nowrap text-sm tabular-nums text-ink-2 min-[400px]:inline sm:ml-2"
          data-testid="header-portfolio-date"
        >
          <span class="sr-only">{{ t('nav.portfolioDate') }}</span> {{ formatDateShort(portfolioDate) }}
        </time>
        <!-- Date plus ancienne qu'aujourd'hui : Actualiser relit le GoogleSheet en base, sur place -->
        <button
          v-if="portfolioStale || refreshing || refreshError"
          type="button"
          class="ml-2 hidden whitespace-nowrap rounded-md text-sm font-medium text-accent hover:text-accent-hover hover:underline disabled:cursor-wait disabled:text-ink-3 disabled:no-underline min-[400px]:inline"
          :disabled="refreshing"
          :aria-busy="refreshing"
          :title="t('nav.refreshSheetLabel', { menu: MENU_NAMES.sheet })"
          data-testid="header-refresh-sheet"
          @click="refreshSheet"
        >
          {{ refreshing ? t('nav.refreshing') : t('nav.refreshSheet') }}
        </button>
        <span v-if="refreshError && !refreshing" role="alert" class="ml-2 hidden truncate text-sm text-danger min-[400px]:inline" :title="refreshError">
          {{ t('nav.refreshFailed') }}
        </span>
      </div>

      <!-- Menu ordinateur -->
      <nav :aria-label="t('nav.main')" class="hidden items-center lg:ml-auto lg:flex">
        <ul class="flex items-center gap-1">
          <li v-for="link in LINKS" :key="link.to">
            <!-- Rubrique fermée pendant la démo : grisée, sans lien -->
            <span v-if="isLocked(link)" :class="[linkClasses, LOCKED_CLASSES]" aria-disabled="true" :title="lockedTitle" :data-testid="`nav-locked-${link.to.slice(1)}`">
              {{ link.label }}
              <span class="sr-only">{{ t('demo.locked.short') }}</span>
              <span v-if="link.beta" :class="['pointer-events-none absolute -top-1.5 right-0.5', BETA_CLASSES]">{{ t('nav.beta') }}</span>
            </span>
            <router-link
              v-else
              :to="link.to"
              :class="[linkClasses, isActive(link) ? '!text-ink after:!bg-accent' : '']"
              :aria-current="isActive(link) ? 'page' : undefined"
            >
              {{ link.label }}
              <!-- En exposant, au-dessus de la fin du nom : aucune largeur en plus (à 1024 px, le menu tient tout juste) -->
              <span v-if="link.beta" :class="['pointer-events-none absolute -top-1.5 right-0.5', BETA_CLASSES]">{{ t('nav.beta') }}</span>
            </router-link>
          </li>
        </ul>
      </nav>

      <div class="flex items-center gap-1 lg:ml-2">
        <!-- Compte et réglages (devise, langue, mode sombre, Privacy, PDF), tout à droite -->
        <AccountMenu class="hidden sm:block" />

        <!-- Bouton burger (mobile) -->
        <button
          ref="burger"
          type="button"
          class="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-ink hover:bg-wash lg:hidden"
          aria-controls="menu-mobile"
          :aria-expanded="open"
          :aria-label="open ? t('nav.closeMenu') : t('nav.openMenu')"
          @click="open = !open"
        >
          <svg v-if="!open" viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
          <svg v-else viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    </div>

    <!-- Menu mobile -->
    <nav
      v-show="open"
      id="menu-mobile"
      :aria-label="t('nav.mainMobile')"
      class="border-t border-line bg-paper lg:hidden"
    >
      <ul class="page-container space-y-1 py-3">
        <li v-for="link in LINKS" :key="link.to">
          <!-- Rubrique fermée pendant la démo : grisée, sans lien, avec la raison -->
          <span v-if="isLocked(link)" class="flex min-h-12 flex-wrap items-center gap-x-2 rounded-lg px-3 py-2 text-base font-medium" :class="LOCKED_CLASSES" aria-disabled="true">
            {{ link.label }}
            <span v-if="link.beta" :class="['inline-block', BETA_CLASSES]">{{ t('nav.beta') }}</span>
            <span class="basis-full text-xs font-normal">{{ t('demo.locked.short') }}</span>
          </span>
          <router-link
            v-else
            :to="link.to"
            class="flex h-12 items-center rounded-lg px-3 text-base font-medium text-ink-2 hover:bg-wash hover:text-ink"
            :class="isActive(link) ? 'bg-accent-wash !text-accent' : ''"
            :aria-current="isActive(link) ? 'page' : undefined"
          >
            {{ link.label }}
            <span v-if="link.beta" :class="['ml-2 inline-block', BETA_CLASSES]">{{ t('nav.beta') }}</span>
          </router-link>
        </li>
        <!-- Compte et réglages : dans l'en-tête à partir de 640 px, ici en dessous -->
        <li class="sm:hidden">
          <AccountMenu variant="mobile" @done="close()" />
        </li>
      </ul>
    </nav>
  </header>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { MENU_NAMES } from '../i18n/menu.js'
import AccountMenu from './AccountMenu.vue'
import { demoLockedSection, demoProfile } from '../lib/demo.js'
import { PLAN_PATH } from '../lib/planMenu.js'
import { explorePath } from '../lib/explore.js'
import { session } from '../lib/auth.js'
import { formatDateShort } from '../lib/format.js'
import { loadPortfolioDate, portfolioDate, portfolioStale, refreshError, refreshing, refreshSheet } from '../lib/portfolioDate.js'

// Fichier de public/ : lien direct, pas d'import (Vite refuse de charger /logo.svg comme module dans les tests)
const LOGO = '/logo.svg'

// Numéro de la dernière PR en ligne, donné au build par version.sh (vide en développement : rien n'est affiché)
const PR_NUMBER = import.meta.env.VITE_APP_PR

const { t } = useI18n()

// Noms des menus : toujours en anglais (i18n/menu.js), non traduits
// `under` : adresses qui font partie de la rubrique (anciennes adresses : router/legacyPaths.js, redirigées)
// `beta` : rubrique encore en bêta, mention « Bêta » à côté de son nom
const LINKS = [
  { label: MENU_NAMES.sheet, to: '/googlesheet', under: ['/googlesheet'] },
  {
    label: MENU_NAMES.charts,
    to: '/charts',
    under: ['/charts'],
  },
  { label: MENU_NAMES.plan, to: PLAN_PATH, under: [PLAN_PATH], beta: true },
  {
    label: MENU_NAMES.explore,
    get to() {
      return explorePath(session)
    },
    under: ['/macro', '/explore', '/resources'],
    beta: true,
  },
]

// Mention « Bêta » : petite pastille, en exposant dans le menu de l'ordinateur, à côté du nom dans le menu mobile
const BETA_CLASSES = 'rounded px-1 text-[0.5625rem] font-semibold uppercase leading-[0.875rem] tracking-wide bg-accent-wash text-accent'

// Pendant la démo (lib/demo.js), Plan, Macro et Resources sont fermés : grisés, sans lien
const isLocked = (link) => Boolean(demoProfile.value) && Boolean(demoLockedSection(link.to))
const lockedTitle = computed(() => t('demo.locked.title'))
const LOCKED_CLASSES = 'cursor-not-allowed !text-ink-3 opacity-60 hover:!text-ink-3'

const isActive = (link) => link.under.some((base) => route.path === base || route.path.startsWith(`${base}/`))

// Lien actif : trait d'accent sous le texte, collé au bord bas de l'en-tête
const linkClasses =
  'relative block rounded-md px-3 py-2 text-[0.9375rem] font-medium text-ink-2 transition-colors hover:text-ink ' +
  'after:absolute after:inset-x-3 after:-bottom-[11px] after:h-0.5 after:rounded-full after:bg-transparent'

const route = useRoute()

const open = ref(false)
const root = ref(null)
const burger = ref(null)

function close(restoreFocus = false) {
  if (!open.value) return
  open.value = false
  if (restoreFocus) burger.value?.focus()
}

function onKeydown(event) {
  if (event.key === 'Escape') close(true)
}

function onPointerDown(event) {
  if (open.value && root.value && !root.value.contains(event.target)) close()
}

onMounted(() => {
  loadPortfolioDate()
  document.addEventListener('keydown', onKeydown)
  document.addEventListener('pointerdown', onPointerDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('pointerdown', onPointerDown)
})

// Après un clic sur un lien, la page change : le menu se referme
watch(
  () => route.fullPath,
  () => close(),
)
</script>
