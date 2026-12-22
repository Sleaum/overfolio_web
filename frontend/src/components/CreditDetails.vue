<!--
  Flow, sous « Tes crédits » : le détail de chaque prêt (lib/credits.js), d'après la table portfolio. Capital restant
  dû, et si la ligne du prêt les donne (colonnes facultatives Rate, Payment, End Date) : taux, mensualité, date de fin
  et intérêts qu'il reste à payer. Une mensualité qui contredit la date de fin, ou qui ne rembourse jamais le prêt, est
  signalée sous le tableau. Ce que le site calcule lui-même est marqué « ≈ » et expliqué dessous. Sans aucune
  de ces colonnes, une phrase dit comment les ajouter (page Tutorial).
-->
<template>
  <section
    v-if="loans.length"
    aria-labelledby="titre-detail-credits"
    class="rounded-xl border border-line bg-paper shadow-soft"
    data-testid="credit-details"
  >
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-detail-credits" class="text-h3 text-ink">{{ t('credits.title') }}</h2>
      <p class="mt-1 text-sm text-ink-2">{{ t('credits.lead', { date: asOf }) }}</p>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[40rem] border-collapse text-sm">
        <caption class="sr-only">{{ t('credits.title') }}</caption>
        <thead>
          <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
            <th scope="col" class="px-4 py-3 sm:px-6">{{ t('credits.columns.loan') }}</th>
            <th scope="col" class="px-3 py-3 text-right">{{ t('credits.columns.balance') }}</th>
            <th scope="col" class="px-3 py-3 text-right">{{ t('credits.columns.rate') }}</th>
            <th scope="col" class="px-3 py-3 text-right">{{ t('credits.columns.payment') }}</th>
            <th scope="col" class="px-3 py-3 text-right">{{ t('credits.columns.end') }}</th>
            <th scope="col" class="px-4 py-3 text-right sm:px-6">{{ t('credits.columns.interest') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="loan in loans" :key="loan.name" class="border-b border-line last:border-b-0">
            <th scope="row" class="px-4 py-2.5 text-left font-medium text-ink sm:px-6">{{ loan.name }}</th>
            <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(loan.balance) }}</td>
            <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ loan.rate === null ? '–' : `${formatDecimal(loan.rate)} %` }}</td>
            <td class="px-3 py-2.5 text-right tabular-nums text-ink">
              {{ loan.payment === null ? '–' : `${loan.paymentEstimated ? '≈ ' : ''}${formatAmount(loan.payment)}` }}
            </td>
            <td class="px-3 py-2.5 text-right tabular-nums text-ink">
              <template v-if="loan.end">
                {{ `${loan.endEstimated ? '≈ ' : ''}${formatMonthYear(loan.end)}` }}
                <span class="block text-xs text-ink-3">{{ t('credits.monthsLeft', { count: loan.monthsLeft }, loan.monthsLeft) }}</span>
              </template>
              <template v-else>–</template>
            </td>
            <td class="px-4 py-2.5 text-right tabular-nums text-ink sm:px-6">{{ loan.interestLeft === null ? '–' : `≈ ${formatAmount(loan.interestLeft)}` }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <ul v-if="conflicts.length" class="space-y-2 border-t border-line px-4 py-3 text-sm text-ink sm:px-6" data-testid="credit-conflicts">
      <li v-for="item in conflicts" :key="item.name" class="flex gap-3">
        <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-danger" aria-hidden="true"></span>
        <span>{{ item.text }}</span>
      </li>
    </ul>
    <p class="border-t border-line px-4 py-3 text-xs text-ink-3 sm:px-6">
      <template v-if="known">{{ t('credits.hint') }}</template>
      <template v-else>
        {{ t('credits.none') }}
        <router-link to="/googlesheet/tutorial" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ MENU_NAMES.tutorial }}</router-link>
      </template>
    </p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTable } from '../composables/useTable.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { findColumn, latestDate, rowsOf } from '../lib/aggregate.js'
import { creditDetails } from '../lib/credits.js'
import { formatAmount, formatDateLong, formatDecimal, formatMonthYear } from '../lib/format.js'

const { t } = useI18n()

const portfolio = useTable('portfolio')
const today = new Date().toISOString().slice(0, 10)

// Date des positions de portfolio (sinon aujourd'hui) : point de départ des mois restants
const asOfIso = computed(() => {
  const table = portfolio.data.value
  const column = table ? findColumn(table.columns, ['Date']) : null
  return (column && latestDate(rowsOf(table), column)) || today
})
const asOf = computed(() => formatDateLong(asOfIso.value))
const details = computed(() => creditDetails(portfolio.data.value, asOfIso.value))
const loans = computed(() => details.value.loans)
const known = computed(() => details.value.known)
const conflicts = computed(() =>
  loans.value
    .filter((loan) => loan.conflict)
    .map((loan) => {
      const words = { name: loan.name, payment: formatAmount(loan.payment), rate: formatDecimal(loan.rate) }
      return {
        name: loan.name,
        text: loan.conflict.end
          ? t('credits.conflict', { ...words, computed: formatMonthYear(loan.conflict.end), end: formatMonthYear(loan.end) })
          : t('credits.conflictNever', words),
      }
    }),
)
</script>
