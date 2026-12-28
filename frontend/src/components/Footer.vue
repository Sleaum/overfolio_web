<!--
  Pied de page de toutes les pages.
  - Colonne de gauche : nom, numéro de la version en ligne (dernière PR mergée), phrase d'accroche, trois garanties (lecture seule de la feuille, taux de la BCE, connexion
    Google sans mot de passe).
  - Colonnes de liens : Produit (rubriques), Démarrer (Tutorial, Connection, Demo, Resources), Compte (selon la
    session : se connecter, ou mon abonnement, résilier tant qu'un abonnement court, Admin pour le propriétaire, se
    déconnecter) et Contact (« Signaler un bug » et « Nous contacter » : un e-mail à l'administrateur, adresse donnée par
    /api/auth/me/, CONTACT_EMAIL ou le propriétaire ; colonne cachée sans adresse). Le mail d'un bug est prérempli avec
    l'adresse de la page. Noms des rubriques et menus toujours en anglais (i18n/menu.js).
  - Ligne des pages légales (lib/legalPages.js) : mentions légales, confidentialité, conditions.
  - Bande du bas : copyright et avertissement (pas de conseil en investissement), bouton « Haut de page ».
-->
<template>
  <footer class="border-t border-line bg-wash">
    <div class="page-container py-12 lg:py-14">
      <div class="grid gap-10 lg:grid-cols-12 lg:gap-8">
        <!-- Marque et garanties -->
        <div class="lg:col-span-5">
          <div class="flex items-end gap-2">
            <router-link to="/" class="inline-flex items-center gap-2 font-logo text-lg text-ink hover:text-accent">
              <img :src="LOGO" alt="" class="h-6 w-6" />
              <!-- En minuscules, comme l'en-tête : même dessin pour toutes les lettres -->
              overfolio
            </router-link>
            <!-- Version en ligne, en bas à droite du nom : même pastille que « Bêta » -->
            <span v-if="PR_NUMBER" :class="['whitespace-nowrap', BETA_CLASSES]" data-testid="footer-version">{{ t('nav.version', { number: PR_NUMBER }) }}</span>
          </div>
          <p class="mt-3 max-w-sm text-ink-2">{{ t('footer.tagline') }}</p>
          <ul class="mt-5 space-y-2 text-sm text-ink-2">
            <li v-for="key in TRUST" :key="key" class="flex items-start gap-2.5">
              <svg viewBox="0 0 20 20" class="mt-0.5 h-4 w-4 shrink-0 text-success" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4.5 10.5l3.5 3.5 7.5-8" />
              </svg>
              <span>{{ t(`footer.trust.${key}`) }}</span>
            </li>
          </ul>
        </div>

        <!-- Liens -->
        <nav
          class="grid grid-cols-2 gap-8 lg:col-span-7"
          :class="columns.length > 3 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'"
          :aria-label="t('footer.pagesLabel')"
        >
          <div v-for="column in columns" :key="column.key">
            <h2 class="text-xs font-semibold uppercase tracking-wide text-ink-3">{{ t(`footer.columns.${column.key}`) }}</h2>
            <ul class="mt-4 space-y-2.5 text-sm">
              <li v-for="link in column.links" :key="link.label">
                <button v-if="link.action" type="button" :class="LINK" @click="link.action">{{ link.label }}</button>
                <a v-else-if="link.href" :href="link.href" :class="LINK" :data-testid="link.testid">{{ link.label }}</a>
                <router-link v-else :to="link.to" :class="LINK" :data-testid="link.testid">{{ link.label }}</router-link>
              </li>
            </ul>
          </div>
        </nav>
      </div>

      <!-- Pages légales -->
      <nav class="mt-10" :aria-label="t('footer.columns.legal')">
        <ul class="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <li v-for="(path, page) in LEGAL_PATHS" :key="page">
            <router-link :to="path" :class="LINK" :data-testid="`footer-${page}`">{{ t(`footer.legal.${page}`) }}</router-link>
          </li>
        </ul>
      </nav>

      <!-- Bande du bas -->
      <div class="mt-6 flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-start sm:justify-between">
        <div class="text-sm">
          <p class="font-medium text-ink-2">{{ t('footer.copyright', { year }) }}</p>
          <p class="mt-1 max-w-2xl text-ink-3">{{ t('footer.disclaimer') }}</p>
        </div>
        <button
          type="button"
          class="-ml-2 inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg px-2 py-1 sm:-mr-2 sm:ml-0 text-sm font-medium text-ink-2 hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
          @click="toTop"
        >
          <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M10 15V5M5.5 9.5L10 5l4.5 4.5" />
          </svg>
          {{ t('footer.backToTop') }}
        </button>
      </div>
    </div>
  </footer>
</template>

<script setup>
import { explorePath } from '../lib/explore.js'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { MENU_NAMES } from '../i18n/menu.js'
import { OWNER_PATH, SUBSCRIPTION_PATH, VISIBILITY_PATH, sheetPath } from '../lib/access.js'
import { LOGIN_PATH, session, signOut } from '../lib/auth.js'
import { BETA_CLASSES } from '../lib/betaBadge.js'
import { DEMO_PATH } from '../lib/demo.js'
import { LEGAL_PATHS } from '../lib/legalPages.js'
import { PLAN_PATH } from '../lib/planMenu.js'
import { canCancel, subscriptionState } from '../lib/subscription.js'

// Fichier de public/ : lien direct, pas d'import (Vite refuse de charger /logo.svg comme module dans les tests)
const LOGO = '/logo.svg'

// Numéro de la dernière PR en ligne, donné au build par version.sh (vide en développement : rien n'est affiché)
const PR_NUMBER = import.meta.env.VITE_APP_PR

const { t } = useI18n()
const route = useRoute()
const year = new Date().getFullYear()

const TRUST = ['readOnly', 'fx', 'google']
const LINK = 'text-left text-ink-2 hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring rounded'

const columns = computed(() => {
  // Compte : selon la session ; résiliation en ligne accessible depuis toutes les pages tant qu'un abonnement court
  const account = session.authenticated
    ? [
        { to: SUBSCRIPTION_PATH, label: t('account.subscription') },
        ...(canCancel(subscriptionState(session)) ? [{ to: SUBSCRIPTION_PATH, label: t('footer.cancel'), testid: 'footer-cancel' }] : []),
        ...(session.owner
          ? [
              { to: OWNER_PATH, label: MENU_NAMES.owner },
              { to: VISIBILITY_PATH, label: MENU_NAMES.visibility },
            ]
          : []),
        { action: () => signOut(), label: t('account.signOut') },
      ]
    : [{ to: LOGIN_PATH, label: t('account.signInGoogle') }]
  return [
    {
      key: 'product',
      links: [
        { to: sheetPath(session), label: MENU_NAMES.sheet },
        { to: '/charts', label: MENU_NAMES.charts },
        { to: PLAN_PATH, label: MENU_NAMES.plan },
        { to: explorePath(session), label: MENU_NAMES.explore },
      ],
    },
    {
      key: 'start',
      links: [
        { to: '/googlesheet/tutorial', label: MENU_NAMES.tutorial },
        { to: '/googlesheet', label: MENU_NAMES.connection },
        { to: DEMO_PATH, label: MENU_NAMES.demo },
      ],
    },
    { key: 'account', links: account },
    ...(session.contactEmail ? [{ key: 'contact', links: contactLinks(session.contactEmail) }] : []),
  ]
})

/** E-mails à l'administrateur : un bug (prérempli avec l'adresse de la page), ou un message libre. */
function contactLinks(email) {
  const mail = (subject, body = '') =>
    `mailto:${email}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ''}`
  const page = `${window.location.origin}${route.fullPath}`
  return [
    { href: mail(t('footer.contact.bugSubject'), t('footer.contact.bugBody', { page })), label: t('footer.contact.bug'), testid: 'footer-bug' },
    { href: mail(t('footer.contact.messageSubject')), label: t('footer.contact.message'), testid: 'footer-contact' },
  ]
}

function toTop() {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}
</script>
