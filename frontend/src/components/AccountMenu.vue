<!--
  Compte et réglages : le bouton tout à droite de l'en-tête, et le menu qu'il ouvre.
  Bouton : « Connexion » (icône seule entre 1024 et 1280 px) pour un visiteur ; photo Google (ou initiale) une fois
  connecté. Il ouvre toujours le même menu :
  - connecté : nom et e-mail ;
  - les réglages (AccountSettings.vue) : devise, langue, mode sombre, Privacy, PDF de tout le site ;
  - une phrase sur l'endroit où ils sont gardés (sur le compte, ou par ce navigateur) ;
  - connecté : « Mon abonnement » (page /abonnement : état, paiement, portail Stripe) ;
  - propriétaire du site seulement : « Admin » (page /owner : comptes, abonnements, activité) et « Chart visibility »
    (page /owner/charts : graphiques de Charts affichés ou masqués pour tous), puis Simulation, Models et Resources
    visibility (graphiques de Simulation et de Models, rubriques de Resources) ;
  - « Se connecter avec Google » (vers /newpage, retour ensuite sur la page en cours) ou « Se déconnecter ».
  Menu accessible : aria-expanded, Échap et clic à l'extérieur le ferment, le focus revient au bouton.
  variant="mobile" : le même contenu en liste, dans le menu burger des petits écrans (sous 640 px).
  État de la connexion : lib/auth.js.
-->
<template>
  <!-- Petit écran : dans le menu burger (Header.vue), en liste -->
  <div v-if="variant === 'mobile'" class="border-t border-line pt-3">
    <div v-if="session.authenticated" class="px-3 pb-2">
      <p v-if="name" class="truncate font-semibold text-ink">{{ name }}</p>
      <p class="truncate text-sm text-ink-2">{{ email }}</p>
    </div>
    <AccountSettings @pdf="startPdf" />
    <p class="px-3 pt-2 text-xs text-ink-3">{{ whereKept }}</p>
    <div class="mt-2 border-t border-line pt-2">
      <router-link
        v-if="session.authenticated"
        :to="SUBSCRIPTION_PATH"
        class="flex h-12 items-center rounded-lg px-3 text-base font-medium text-ink-2 hover:bg-wash hover:text-ink"
        data-testid="account-subscription-mobile"
        @click="emit('done')"
      >
        {{ t('account.subscription') }}
      </router-link>
      <router-link
        v-if="session.owner"
        :to="OWNER_PATH"
        class="flex h-12 items-center rounded-lg px-3 text-base font-medium text-ink-2 hover:bg-wash hover:text-ink"
        data-testid="account-owner-mobile"
        @click="emit('done')"
      >
        {{ MENU_NAMES.owner }}
      </router-link>
      <router-link
        v-if="session.owner"
        :to="OWNER_CHARTS_PATH"
        class="flex h-12 items-center rounded-lg px-3 text-base font-medium text-ink-2 hover:bg-wash hover:text-ink"
        data-testid="account-owner-charts-mobile"
        @click="emit('done')"
      >
        {{ MENU_NAMES.ownerCharts }}
      </router-link>
      <template v-if="session.owner">
        <router-link
          v-for="link in visibilityLinks"
          :key="link.to"
          :to="link.to"
          class="flex h-12 items-center rounded-lg px-3 text-base font-medium text-ink-2 hover:bg-wash hover:text-ink"
          :data-testid="`account-owner-${link.kind}-mobile`"
          @click="emit('done')"
        >
          {{ link.label }}
        </router-link>
      </template>
      <router-link
        v-if="session.loaded && !session.authenticated"
        :to="loginTarget"
        class="flex h-12 items-center gap-2 rounded-lg px-3 text-base font-medium text-accent hover:bg-wash hover:text-accent-hover"
        data-testid="account-sign-in-mobile"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
        {{ t('account.signInGoogle') }}
      </router-link>
      <button
        v-else-if="session.authenticated"
        type="button"
        class="flex h-12 w-full items-center rounded-lg px-3 text-left text-base font-medium text-ink-2 hover:bg-wash hover:text-ink disabled:opacity-50"
        :disabled="busy"
        :aria-busy="busy"
        data-testid="account-sign-out-mobile"
        @click="signOutNow"
      >
        {{ t('account.signOut') }}
      </button>
      <p v-if="error" role="alert" class="px-3 pb-2 text-xs text-danger">{{ error }}</p>
    </div>
  </div>

  <div v-else ref="root" class="relative">
    <button
      ref="button"
      type="button"
      class="inline-flex h-11 items-center gap-1.5 rounded-lg text-sm font-semibold text-ink-2 hover:bg-wash hover:text-ink"
      :class="session.authenticated ? 'w-11 justify-center' : 'px-2.5'"
      aria-haspopup="true"
      aria-controls="account-menu"
      :aria-expanded="open"
      :aria-label="session.authenticated ? t('account.menu', { email }) : t('account.menuSignedOut')"
      :title="session.authenticated ? email : t('account.menuSignedOut')"
      data-testid="account-button"
      @click="open = !open"
    >
      <template v-if="session.authenticated">
        <img
          v-if="picture && !pictureFailed"
          :src="picture"
          alt=""
          referrerpolicy="no-referrer"
          class="h-8 w-8 rounded-full object-cover"
          @error="pictureFailed = true"
        />
        <span v-else class="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm font-bold text-on-accent" aria-hidden="true">
          {{ initial }}
        </span>
      </template>
      <template v-else>
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
        <!-- Entre 1024 et 1280 px, le menu de l'ordinateur prend la place : icône seule -->
        <span class="hidden sm:inline lg:hidden xl:inline" aria-hidden="true">{{ t('account.signIn') }}</span>
      </template>
    </button>

    <div
      v-show="open"
      id="account-menu"
      class="absolute right-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-paper p-2 shadow-soft"
      data-testid="account-menu"
    >
      <div v-if="session.authenticated" class="border-b border-line px-3 pb-3 pt-2">
        <p v-if="name" class="truncate font-semibold text-ink">{{ name }}</p>
        <p class="truncate text-sm text-ink-2" data-testid="account-email">{{ email }}</p>
      </div>
      <div class="py-1" :class="{ 'pt-2': session.authenticated }">
        <AccountSettings @pdf="startPdf" />
      </div>
      <p class="px-3 pb-2 text-xs text-ink-3">{{ whereKept }}</p>
      <div class="border-t border-line pt-1">
        <router-link
          v-if="session.authenticated"
          :to="SUBSCRIPTION_PATH"
          class="flex h-10 w-full items-center rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-wash hover:text-ink"
          data-testid="account-subscription"
        >
          {{ t('account.subscription') }}
        </router-link>
        <router-link
          v-if="session.owner"
          :to="OWNER_PATH"
          class="flex h-10 w-full items-center rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-wash hover:text-ink"
          data-testid="account-owner"
        >
          {{ MENU_NAMES.owner }}
        </router-link>
        <router-link
          v-if="session.owner"
          :to="OWNER_CHARTS_PATH"
          class="flex h-10 w-full items-center rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-wash hover:text-ink"
          data-testid="account-owner-charts"
        >
          {{ MENU_NAMES.ownerCharts }}
        </router-link>
        <template v-if="session.owner">
          <router-link
            v-for="link in visibilityLinks"
            :key="link.to"
            :to="link.to"
            class="flex h-10 w-full items-center rounded-lg px-3 text-sm font-medium text-ink-2 hover:bg-wash hover:text-ink"
            :data-testid="`account-owner-${link.kind}`"
          >
            {{ link.label }}
          </router-link>
        </template>
        <router-link
          v-if="session.loaded && !session.authenticated"
          :to="loginTarget"
          class="flex h-10 w-full items-center gap-2 rounded-lg px-3 text-sm font-semibold text-accent hover:bg-wash hover:text-accent-hover"
          data-testid="account-sign-in"
        >
          {{ t('account.signInGoogle') }}
        </router-link>
        <button
          v-else-if="session.authenticated"
          type="button"
          class="flex h-10 w-full items-center rounded-lg px-3 text-left text-sm font-medium text-ink-2 hover:bg-wash hover:text-ink disabled:opacity-50"
          :disabled="busy"
          :aria-busy="busy"
          data-testid="account-sign-out"
          @click="signOutNow"
        >
          {{ t('account.signOut') }}
        </button>
        <p v-if="error" role="alert" class="px-3 pt-1 text-xs text-danger">{{ error }}</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { MENU_NAMES } from '../i18n/menu.js'
import { OWNER_CHARTS_PATH, OWNER_PATH, OWNER_VISIBILITY_PATHS, SUBSCRIPTION_PATH } from '../lib/access.js'
import { session, signOut } from '../lib/auth.js'
import { exportSite } from '../lib/pdfExport.js'
import AccountSettings from './AccountSettings.vue'

// Propriétaire : Simulation visibility, Models visibility, Resources visibility, sous Chart visibility
const visibilityLinks = ['simulation', 'models', 'resources'].map((kind) => ({
  kind,
  to: OWNER_VISIBILITY_PATHS[kind],
  label: MENU_NAMES[`owner${kind[0].toUpperCase()}${kind.slice(1)}`],
}))

defineProps({
  variant: { type: String, default: 'header' }, // 'header' | 'mobile'
})
const emit = defineEmits(['done']) // le menu burger se ferme (version mobile)

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const open = ref(false)
const busy = ref(false)
const error = ref('')
const pictureFailed = ref(false)
const root = ref(null)
const button = ref(null)

const email = computed(() => session.user?.email ?? '')
const name = computed(() => session.user?.name ?? '')
const picture = computed(() => session.user?.picture ?? '')
const initial = computed(() => (name.value || email.value || '?').trim().charAt(0).toUpperCase())
// Où sont gardés les réglages
const whereKept = computed(() => (session.authenticated ? t('account.synced') : t('account.keptHere')))

// Après la connexion, retour sur la page en cours (sauf depuis la page de connexion elle-même)
const loginTarget = computed(() =>
  route.path === '/newpage' ? { path: '/newpage' } : { path: '/newpage', query: { next: route.fullPath } },
)

// PDF : le menu se ferme d'abord (il serait photographié), puis le site est parcouru
function startPdf() {
  open.value = false
  emit('done')
  exportSite(router)
}

async function signOutNow() {
  busy.value = true
  error.value = ''
  try {
    await signOut() // recharge la page
    open.value = false
  } catch (failure) {
    error.value = failure.message
  } finally {
    busy.value = false
  }
}

function close(restoreFocus = false) {
  if (!open.value) return
  open.value = false
  if (restoreFocus) nextTick(() => button.value?.focus())
}

function onKeydown(event) {
  if (event.key === 'Escape') close(true)
}

function onPointerDown(event) {
  if (open.value && root.value && !root.value.contains(event.target)) close()
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
  document.addEventListener('pointerdown', onPointerDown)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  document.removeEventListener('pointerdown', onPointerDown)
})

watch(
  () => route.fullPath,
  () => close(),
)
watch(picture, () => {
  pictureFailed.value = false
})
</script>
