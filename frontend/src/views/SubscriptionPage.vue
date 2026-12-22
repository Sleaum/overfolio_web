<!--
  Page d'abonnement (/abonnement), ouverte à tout compte connecté.
  - Membre (sans accès complet) : c'est là que mènent Charts et Plan (garde du routeur, lib/access.js ;
    réponse 402 de l'API, lib/api.js). Bouton qui ouvre la page de paiement hébergée par Stripe (abonnement annuel,
    essai gratuit au premier abonnement), lien vers la page GoogleSheet, ouverte aux membres.
  - Abonné : état de l'abonnement (essai, renouvellement, résiliation, paiement refusé) et « Gérer mon abonnement »
    (portail client Stripe : carte, factures, résiliation).
  - Accès complet sans abonnement (propriétaire, accès gratuit) : rien à faire, lien vers la page demandée (?next=).
  - Résiliation en ligne (article L215-1-1 du code de la consommation) : section « Résilier mon abonnement », visible
    tant que l'abonnement court, avec ses conditions ; le bouton ouvre directement l'écran de résiliation de Stripe.
  Retour de Stripe : ?checkout=success (la page attend que le webhook ait ouvert l'accès, lib/subscription.js),
  ?checkout=cancel, ou ?resiliation=ok (la page attend que la résiliation soit enregistrée). Le retour lui-même ne
  change rien : seul le serveur décide.
-->
<template>
  <div class="page-container py-12 sm:py-16">
    <div class="mx-auto w-full max-w-xl">
      <div class="rounded-xl border border-line bg-paper p-6 shadow-soft sm:p-8">
        <h1 class="text-h2 text-ink">{{ t('pages.subscription') }}</h1>

        <!-- Retour de la page de paiement -->
        <div
          v-if="checkout === 'activating'"
          role="status"
          class="mt-6 flex items-center gap-3 rounded-lg border border-line bg-wash p-4 text-sm text-ink-2"
          data-testid="subscription-activating"
        >
          <span class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-accent" aria-hidden="true" />
          {{ t('subscription.activating') }}
        </div>
        <p
          v-else-if="checkout === 'activated'"
          role="status"
          class="mt-6 rounded-lg border border-success-line bg-success-wash p-4 text-sm text-success"
          data-testid="subscription-activated"
        >
          {{ t('subscription.activated') }}
        </p>
        <p v-else-if="checkout === 'slow'" role="alert" class="mt-6 rounded-lg border border-line bg-wash p-4 text-sm text-ink-2">
          {{ t('subscription.slow') }}
        </p>
        <p v-else-if="checkout === 'cancel'" role="status" class="mt-6 rounded-lg border border-line bg-wash p-4 text-sm text-ink-2">
          {{ t('subscription.canceled') }}
        </p>
        <!-- Retour de l'écran de résiliation de Stripe -->
        <div
          v-else-if="checkout === 'resiliating'"
          role="status"
          class="mt-6 flex items-center gap-3 rounded-lg border border-line bg-wash p-4 text-sm text-ink-2"
        >
          <span class="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-accent" aria-hidden="true" />
          {{ t('subscription.cancelPending') }}
        </div>
        <p
          v-else-if="checkout === 'resiliated'"
          role="status"
          class="mt-6 rounded-lg border border-success-line bg-success-wash p-4 text-sm text-success"
          data-testid="subscription-resiliated"
        >
          {{ t('subscription.cancelDone') }}
        </p>

        <!-- Abonnement en cours (essai, payé, résilié, paiement refusé) -->
        <template v-if="subscribed">
          <p class="mt-4 font-semibold text-ink" data-testid="subscription-status">{{ statusTitle }}</p>
          <p class="mt-2 text-ink-2">{{ statusText }}</p>
          <div class="mt-8 flex flex-wrap gap-3">
            <AppButton v-if="state.kind !== 'unpaid'" :to="next">{{ t('subscription.continue') }}</AppButton>
            <AppButton
              :variant="state.kind === 'unpaid' || state.kind === 'pastDue' ? 'primary' : 'secondary'"
              :disabled="Boolean(busy)"
              :aria-busy="busy === 'portal'"
              data-testid="subscription-portal"
              @click="goToPortal"
            >
              {{ busy === 'portal' ? t('subscription.opening') : t('subscription.manage') }}
            </AppButton>
          </div>
          <template v-if="state.kind === 'unpaid'">
            <p class="mt-6 text-sm text-ink-2">{{ t('subscription.sheet') }}</p>
            <AppButton class="mt-3" variant="ghost" size="sm" :to="{ name: 'SheetPage' }">{{ t('subscription.openSheet') }}</AppButton>
          </template>

          <!-- Résiliation en ligne : visible, nommée clairement, conditions rappelées avant le clic -->
          <section v-if="canCancel(state)" id="resilier" class="mt-8 border-t border-line pt-6" data-testid="subscription-cancel-section">
            <h2 class="font-semibold text-ink">{{ t('subscription.cancel') }}</h2>
            <p class="mt-2 text-sm text-ink-2">{{ t(`subscription.cancelInfo.${state.kind}`, { date }) }}</p>
            <p class="mt-2 text-sm text-ink-3">{{ t('subscription.cancelHow') }}</p>
            <AppButton
              class="mt-4"
              variant="outline"
              :disabled="Boolean(busy)"
              :aria-busy="busy === 'cancel'"
              data-testid="subscription-cancel"
              @click="goToCancel"
            >
              {{ busy === 'cancel' ? t('subscription.opening') : t('subscription.cancel') }}
            </AppButton>
          </section>
        </template>

        <!-- Accès complet sans abonnement -->
        <template v-else-if="state.kind === 'free'">
          <p class="mt-4 text-ink-2" data-testid="subscription-full">{{ t('subscription.full') }}</p>
          <AppButton class="mt-8" :to="next">{{ t('subscription.continue') }}</AppButton>
        </template>

        <!-- Membre : abonnement à prendre -->
        <template v-else-if="checkout !== 'activating'">
          <p class="mt-4 text-ink-2" data-testid="subscription-member">
            {{ state.ended ? t('subscription.ended') : t('subscription.reserved') }}
          </p>

          <div v-if="session.billing" class="mt-6 rounded-lg border border-line bg-wash p-5">
            <p class="font-semibold text-ink">{{ t('subscription.plan') }}</p>
            <ul class="mt-3 space-y-2 text-sm text-ink-2">
              <li class="flex gap-2"><span aria-hidden="true" class="text-accent">✓</span>{{ t('subscription.benefitAll') }}</li>
              <li v-if="session.trialDays" class="flex gap-2">
                <span aria-hidden="true" class="text-accent">✓</span>{{ t('subscription.benefitTrial', { days: session.trialDays }) }}
              </li>
              <li class="flex gap-2"><span aria-hidden="true" class="text-accent">✓</span>{{ t('subscription.benefitCancel') }}</li>
              <li class="flex gap-2"><span aria-hidden="true" class="text-accent">✓</span>{{ t('subscription.benefitStripe') }}</li>
            </ul>
            <AppButton
              class="mt-5"
              block
              :disabled="Boolean(busy)"
              :aria-busy="busy === 'checkout'"
              data-testid="subscription-subscribe"
              @click="goToCheckout"
            >
              {{ busy === 'checkout' ? t('subscription.opening') : session.trialDays ? t('subscription.startTrial') : t('subscription.subscribe') }}
            </AppButton>
            <p class="mt-3 text-xs text-ink-3">{{ t('subscription.priceOnStripe') }}</p>
            <button
              v-if="hasBillingAccount(session)"
              type="button"
              class="mt-3 text-sm font-medium text-accent hover:text-accent-hover disabled:opacity-60"
              :disabled="Boolean(busy)"
              @click="goToPortal"
            >
              {{ t('subscription.invoices') }}
            </button>
          </div>
          <p v-else class="mt-6 rounded-lg border border-line bg-wash p-4 text-sm text-ink-2">{{ t('subscription.soon') }}</p>

          <p class="mt-6 text-sm text-ink-2">{{ t('subscription.sheet') }}</p>
          <AppButton class="mt-3" variant="secondary" size="sm" :to="{ name: 'SheetPage' }">{{ t('subscription.openSheet') }}</AppButton>
        </template>

        <p v-if="error" role="alert" class="mt-6 rounded-lg border border-danger-line bg-danger-wash p-4 text-sm text-danger">{{ error }}</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
import { SUBSCRIPTION_PATH } from '../lib/access.js'
import { openBillingPortal, startCheckout } from '../lib/api.js'
import { loadSession, safeNext, session } from '../lib/auth.js'
import { formatDateLong } from '../lib/format.js'
import {
  canCancel,
  cancelRecorded,
  hasBillingAccount,
  isStripeUrl,
  subscriptionState,
  waitForActivation,
  waitForCancellation,
} from '../lib/subscription.js'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

// Page demandée avant d'arriver ici (Charts par défaut)
const next = computed(() => {
  const target = safeNext(typeof route.query.next === 'string' ? route.query.next : '/charts')
  return target === '/' || target.startsWith(SUBSCRIPTION_PATH) ? '/charts' : target
})

const state = computed(() => subscriptionState(session))
const subscribed = computed(() => ['trial', 'trialEnding', 'active', 'ending', 'pastDue', 'unpaid'].includes(state.value.kind))
const date = computed(() => formatDateLong(state.value.date))

const statusTitle = computed(() => t(`subscription.status.${state.value.kind}.title`))
const statusText = computed(() => t(`subscription.status.${state.value.kind}.text`, { date: date.value }))

const busy = ref('') // 'checkout' | 'portal' pendant l'ouverture d'une page Stripe
const error = ref('')
// Retour de Stripe : paiement ('activating' | 'activated' | 'slow' | 'cancel') ou résiliation ('resiliating' | 'resiliated')
const checkout = ref('')
let leaving = false

/** Ouvre une page Stripe (`open` renvoie { url }) ; seule une adresse de Stripe est suivie. */
async function goToStripe(kind, open) {
  busy.value = kind
  error.value = ''
  try {
    const { url } = await open()
    if (!isStripeUrl(url)) throw new Error(t('subscription.badUrl'))
    window.location.assign(url) // busy reste vrai : la page s'en va
  } catch (failure) {
    busy.value = ''
    error.value = failure.message
    if (failure.code === 'already_subscribed' || failure.code === 'nothing_to_cancel') loadSession()
  }
}

const goToCheckout = () => goToStripe('checkout', startCheckout)
const goToPortal = () => goToStripe('portal', () => openBillingPortal())
const goToCancel = () => goToStripe('cancel', () => openBillingPortal('cancel'))

onMounted(async () => {
  const result = route.query.checkout
  const resiliation = route.query.resiliation
  if (result !== 'success' && result !== 'cancel' && resiliation !== 'ok') return
  // Le paramètre ne sert qu'une fois : retiré de l'adresse (un rechargement ne relance pas l'attente)
  const query = { ...route.query }
  delete query.checkout
  delete query.resiliation
  router.replace({ query })
  if (resiliation === 'ok') {
    if (!cancelRecorded(session)) {
      checkout.value = 'resiliating'
      await waitForCancellation({ load: loadSession, stopped: () => leaving })
    }
    if (!leaving) checkout.value = 'resiliated'
    return
  }
  if (result === 'cancel') {
    checkout.value = 'cancel'
    return
  }
  if (session.level === 'full' && session.subscription?.paid) {
    checkout.value = 'activated'
    return
  }
  checkout.value = 'activating'
  const active = await waitForActivation({ load: loadSession, stopped: () => leaving })
  if (!leaving) checkout.value = active ? 'activated' : 'slow'
})

onBeforeUnmount(() => {
  leaving = true
})
</script>
