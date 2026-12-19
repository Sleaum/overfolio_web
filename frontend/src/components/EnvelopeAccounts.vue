<!--
  Envelopes : plafonds et dates clés de chaque enveloppe (lib/envelopeAccounts.js), d'après l'onglet facultatif
  `envelopes` de la feuille (date d'ouverture, versements cumulés ; plafond et type au besoin). Les plafonds connus
  (PEA, Livret A…) sont en euros, convertis dans la devise d'affichage. Sans l'onglet, une phrase dit comment l'ajouter.
-->
<template>
  <section id="plafonds" aria-labelledby="titre-plafonds" class="scroll-mt-24 rounded-xl border border-line bg-paper shadow-soft" data-testid="envelope-accounts">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-plafonds" class="text-h3 text-ink">{{ t('envelopeAccounts.title') }}</h2>
      <p class="mt-1 text-sm text-ink-2">{{ t('envelopeAccounts.lead') }}</p>
    </div>

    <div v-if="table.loading.value && !table.data.value" role="status" class="m-4 h-24 rounded-lg bg-wash motion-safe:animate-pulse sm:m-6">
      <span class="sr-only">{{ t('envelopeAccounts.loading') }}</span>
    </div>

    <p v-else-if="!accounts.length" class="px-4 py-5 text-ink-2 sm:px-6" data-testid="envelope-accounts-none">
      {{ t('envelopeAccounts.none') }}
      <router-link to="/googlesheet/tutorial" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.tutorial }}</router-link>
    </p>

    <template v-else>
      <ul class="divide-y divide-line px-4 sm:px-6">
        <li v-for="account in accounts" :key="account.name" class="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_minmax(0,16rem)]">
          <div>
            <p class="font-semibold text-ink">{{ account.name }}</p>
            <p class="text-sm text-ink-3">
              <template v-if="account.opened && account.years">{{ t('envelopeAccounts.opened', { date: formatDateLong(account.opened), count: account.years }, account.years) }}</template>
              <template v-else-if="account.opened">{{ t('envelopeAccounts.openedRecent', { date: formatDateLong(account.opened) }) }}</template>
              <template v-else>{{ t('envelopeAccounts.noDate') }}</template>
            </p>
          </div>
          <div class="text-sm">
            <template v-if="account.ceiling !== null">
              <p class="flex items-baseline justify-between gap-3">
                <span class="tabular-nums text-ink">
                  {{ t('envelopeAccounts.paidIn', { amount: account.contributions === null ? '–' : formatAmount(account.contributions), ceiling: formatAmount(account.ceiling) }) }}
                </span>
                <span v-if="account.room !== null" class="shrink-0 tabular-nums text-ink-2">{{ t('envelopeAccounts.room', { amount: formatAmount(account.room) }) }}</span>
              </p>
              <div v-if="account.share !== null" class="mt-1.5 h-1.5 overflow-hidden rounded-full bg-wash" aria-hidden="true">
                <div class="h-full rounded-full bg-accent" :style="{ width: `${Math.max(2, account.share * 100).toFixed(1)}%` }"></div>
              </div>
            </template>
            <p v-else class="tabular-nums text-ink">
              {{ account.contributions === null ? t('envelopeAccounts.noContributions') : t('envelopeAccounts.paidInNoCeiling', { amount: formatAmount(account.contributions) }) }}
            </p>
          </div>
          <p class="text-sm" :class="account.keyDate && !account.keyReached ? 'text-ink' : 'text-ink-3'">
            <template v-if="account.keyDate">
              {{ t(account.keyReached ? 'envelopeAccounts.keyReached' : 'envelopeAccounts.keyUpcoming', { years: account.keyYears, date: formatDateLong(account.keyDate) }) }}
              <span class="block text-xs text-ink-3">{{ t(`envelopeAccounts.keyMeaning.${account.kind === 'lifeInsurance' ? 'lifeInsurance' : 'pea'}`) }}</span>
            </template>
            <template v-else>{{ t('envelopeAccounts.noKeyDate') }}</template>
          </p>
        </li>
      </ul>
      <p class="border-t border-line px-4 py-3 text-xs text-ink-3 sm:px-6">{{ t('envelopeAccounts.hint') }}</p>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTable } from '../composables/useTable.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { convertLatest, displayCurrency } from '../lib/displayCurrency.js'
import { envelopeAccounts } from '../lib/envelopeAccounts.js'
import { formatAmount, formatDateLong } from '../lib/format.js'

const { t } = useI18n()

// Onglet facultatif : absent (pas encore synchronisé), la section invite à l'ajouter
const table = useTable('envelopes')
const today = new Date().toISOString().slice(0, 10)
const accounts = computed(() =>
  table.data.value ? envelopeAccounts(table.data.value, today, (eur) => convertLatest(eur, 'EUR', displayCurrency.value)) : [],
)
</script>
