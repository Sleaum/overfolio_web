<!--
  Barre du bas des téléphones (moins de 640 px) : les quatre rubriques (lib/mainMenu.js) et le compte, toujours sous le
  pouce. Elle remplace le menu burger de l'en-tête (Header.vue), qui reste entre 640 et 1024 px.
  - Rubrique ouverte : icône sur fond d'accent, aria-current.
  - Rubrique fermée pendant la démo : grisée ; la toucher mène à la page Demo, qui dit pourquoi (garde du routeur).
  - « Compte » (« Connexion » pour un visiteur) ouvre un panneau au-dessus de la barre : le menu du compte et ses
    réglages (AccountMenu.vue, variant="mobile"). Échap, toucher à côté ou changer de page le ferme.
  Hauteur : variable CSS --bottom-bar (assets/tailwind.css), que suivent les messages posés en bas de l'écran.
  Absente de l'export PDF (data-pdf-ignore).
-->
<template>
  <div class="sm:hidden" data-pdf-ignore>
    <!-- Place de la barre sous le pied de page -->
    <div class="h-[var(--bottom-bar)] bg-wash" aria-hidden="true"></div>

    <div v-if="open" class="fixed inset-0 z-30 bg-ink/30" aria-hidden="true" data-testid="bottom-bar-backdrop" @click="close()"></div>

    <div
      v-show="open"
      id="bottom-bar-account"
      ref="panel"
      tabindex="-1"
      role="region"
      :aria-label="accountLabel"
      class="fixed inset-x-0 bottom-[var(--bottom-bar)] z-40 max-h-[calc(100vh-var(--bottom-bar)-5rem)] overflow-y-auto overscroll-contain rounded-t-2xl border-t border-line bg-paper px-2 pb-3 shadow-lift focus:outline-none"
      data-testid="bottom-bar-panel"
    >
      <AccountMenu variant="mobile" class="!border-t-0" @done="close()" />
    </div>

    <nav :aria-label="t('nav.mainMobile')" class="fixed inset-x-0 bottom-0 z-40 h-[var(--bottom-bar)] border-t border-line bg-paper" data-testid="bottom-bar">
      <ul class="grid h-[4.25rem] grid-cols-5">
        <li v-for="link in MAIN_MENU" :key="link.label">
          <router-link
            :to="link.to"
            :class="[ITEM, isActive(link) ? 'font-semibold text-accent' : 'font-medium text-ink-2', isMenuLocked(link) ? 'opacity-60' : '']"
            :aria-current="isActive(link) ? 'page' : undefined"
            @click="close()"
          >
            <span :class="[ICON, isActive(link) ? 'bg-accent-wash' : '']">
              <svg viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path :d="link.icon" />
              </svg>
              <span v-if="link.beta" :class="['pointer-events-none absolute -top-1 left-9', BETA_CLASSES]">{{ t('nav.beta') }}</span>
            </span>
            {{ link.label }}
            <span v-if="isMenuLocked(link)" class="sr-only">{{ t('demo.locked.short') }}</span>
          </router-link>
        </li>
        <li>
          <button
            ref="button"
            type="button"
            :class="[ITEM, open ? 'font-semibold text-accent' : 'font-medium text-ink-2']"
            aria-controls="bottom-bar-account"
            :aria-expanded="open"
            data-testid="bottom-bar-account-button"
            @click="toggle"
          >
            <span :class="[ICON, open ? 'bg-accent-wash' : '']">
              <svg viewBox="0 0 24 24" class="h-6 w-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="8.5" r="3.5" />
                <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.200 1.9 7 5.5" />
              </svg>
            </span>
            <span class="max-w-full truncate">{{ accountLabel }}</span>
          </button>
        </li>
      </ul>
    </nav>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { session } from '../lib/auth.js'
import { BETA_CLASSES } from '../lib/betaBadge.js'
import { MAIN_MENU, isMenuActive, isMenuLocked } from '../lib/mainMenu.js'
import AccountMenu from './AccountMenu.vue'

const ITEM = 'flex h-full w-full flex-col items-center justify-center gap-0.5 px-0.5 text-xs max-[359px]:text-[0.625rem]'
const ICON = 'relative flex rounded-full px-4 py-0.5'

const { t } = useI18n()
const route = useRoute()

const open = ref(false)
const panel = ref(null)
const button = ref(null)

const accountLabel = computed(() => (session.loaded && !session.authenticated ? t('account.signIn') : t('nav.account')))
const isActive = (link) => !open.value && isMenuActive(link, route.path)

function toggle() {
  open.value = !open.value
  if (open.value) nextTick(() => panel.value?.focus())
}

function close(restoreFocus = false) {
  if (!open.value) return
  open.value = false
  if (restoreFocus) button.value?.focus()
}

function onKeydown(event) {
  if (event.key === 'Escape') close(true)
}

onMounted(() => document.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => document.removeEventListener('keydown', onKeydown))

watch(
  () => route.fullPath,
  () => close(),
)
</script>
