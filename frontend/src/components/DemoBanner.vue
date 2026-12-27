<!--
  Bandeau du mode démo, en haut de la rubrique Charts (GraphiquesLayout.vue, lib/demo.js) : le profil dont la feuille
  de démo est affichée, ce que montre la démo (et que Plan, Macro et Resources sont fermés pendant ce
  temps), et la sortie : Quitter la démo. Un visiteur a aussi « Connexion », pour brancher sa feuille ensuite.
  En quittant, un compte sans accès complet revient sur la page Demo (sa propre feuille, dans Charts, est
  réservée aux abonnés) ; un compte avec accès complet reste sur la page et retrouve sa feuille.
-->
<template>
  <div role="status" class="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-lg border border-line-strong bg-accent-wash px-4 py-3 text-sm" data-testid="demo-banner">
    <p class="font-semibold text-ink">{{ t('demo.banner.title', { profile: t(`demo.profiles.${profile}.name`) }) }}</p>
    <p class="min-w-0 flex-1 basis-72 text-ink-2">{{ t('demo.banner.text') }} {{ t('demo.locked.note') }}</p>
    <div class="flex flex-wrap gap-2">
      <AppButton v-if="session.loaded && !session.authenticated" size="sm" data-testid="demo-sign-in" @click="signIn">{{ t('account.signIn') }}</AppButton>
      <AppButton variant="secondary" size="sm" @click="leave">{{ t('demo.banner.leave') }}</AppButton>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import AppButton from './ui/AppButton.vue'
import { hasFullAccess } from '../lib/access.js'
import { LOGIN_PATH, session } from '../lib/auth.js'
import { DEMO_PATH, stopDemo } from '../lib/demo.js'

defineProps({
  profile: { type: String, required: true },
})

const { t } = useI18n()
const router = useRouter()

// Un membre quitte d'abord Charts : arrêter la démo sur la page relancerait ses tables sur sa propre feuille (402,
// puis la page d'abonnement). Avec un accès complet, les tables se rechargent sur sa feuille, sur place.
async function leave() {
  if (!hasFullAccess(session)) await router.push(DEMO_PATH)
  stopDemo()
}

// Visiteur : la connexion, puis Connection pour brancher sa feuille ; la démo s'arrête, sinon Plan et Explore resteraient fermés
async function signIn() {
  await router.push({ path: LOGIN_PATH, query: { next: '/googlesheet' } })
  stopDemo()
}
</script>
