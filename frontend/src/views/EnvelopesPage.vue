<!--
  Page « Enveloppes » (/charts/envelopes) : tes enveloppes de placement (CTO, PEA, PER, PEE…), comme la page
  « Portfolio Stocks Enveloppe » de l'ancien rapport Data Studio. Graphiques : lib/charts/envelopes.js.
  En tête : chiffres clés (components/KeyFigures.vue, envelopeFigures) sur les tables déjà lues par les graphiques,
  brut ou net selon le bouton. En bas : plafonds et dates clés (components/EnvelopeAccounts.vue, onglet facultatif
  envelopes), puis plus-values latentes par enveloppe et par ligne (components/UnrealizedGains.vue).
-->
<template>
  <div>
    <PageTabs page="envelopes" />
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.envelopes') }}</h1>
      <p class="mt-3 text-lead text-ink-2">
        {{ t('envelopesPage.lead') }}
      </p>
    </header>

    <!-- Chiffres clés : total, nombre d'enveloppes, la plus grosse, écart sur 12 mois -->
    <KeyFigures
      class="mt-10"
      :title="t('envelopesPage.figures.title')"
      :lead="t('envelopesPage.figures.lead')"
      :items="figures"
      title-id="titre-chiffres-enveloppes"
      testid="envelopes-figures"
    />

    <ChartGroup ref="group" class="mt-10" :charts="ENVELOPE_CHARTS" />

    <!-- Plafonds et dates clés de chaque enveloppe, d'après l'onglet facultatif envelopes -->
    <EnvelopeAccounts class="mt-10" />

    <!-- Plus-values latentes, d'après la colonne facultative Invested de portfolio -->
    <UnrealizedGains v-if="tableOf('portfolio')" class="mt-10" :portfolio="tableOf('portfolio')" />

    <i18n-t keypath="envelopesPage.footer" tag="p" scope="global" class="mt-12 max-w-2xl border-t border-line pt-6 text-ink-2">
      <template #strategy>
        <router-link to="/charts/strategy" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ t('pages.strategy') }}</router-link>
      </template>
    </i18n-t>
  </div>
</template>

<script setup>
import PageTabs from '../components/PageTabs.vue'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ChartGroup from '../components/charts/ChartGroup.vue'
import KeyFigures from '../components/KeyFigures.vue'
import UnrealizedGains from '../components/UnrealizedGains.vue'
import EnvelopeAccounts from '../components/EnvelopeAccounts.vue'
import { amountMode, amountTable } from '../lib/amounts.js'
import { ENVELOPE_CHARTS } from '../lib/charts/index.js'
import { envelopeFigures } from '../lib/charts/envelopes.js'
import { formatAmount, formatAmountChange, formatChange, formatDateLong, formatNumber, percent } from '../lib/format.js'

const { t } = useI18n()
const group = ref(null)

// Tables déjà lues par les graphiques (portfolio ; history avec le mois prochain), brut ou net comme eux
const tableOf = (name) => group.value?.tableOf(name)?.data?.value ?? null
const figures = computed(() => {
  const portfolio = tableOf('portfolio')
  if (!portfolio) return []
  let f = null
  try {
    f = envelopeFigures(amountTable(portfolio, amountMode.value), amountTable(tableOf('history'), amountMode.value))
  } catch {
    return [] // colonnes manquantes : les graphiques disent déjà ce qui ne va pas
  }
  if (!f) return []
  return [
    {
      key: 'total',
      label: t('envelopesPage.figures.total'),
      value: formatAmount(f.total),
      hint: f.share === null ? '' : t('envelopesPage.figures.totalHint', { share: percent(f.share) }),
    },
    { key: 'count', label: t('envelopesPage.figures.count'), value: formatNumber(f.count), hint: f.names.join(', ') },
    {
      key: 'biggest',
      label: t('envelopesPage.figures.biggest'),
      value: f.biggest.name,
      hint: t('envelopesPage.figures.biggestHint', { share: percent(f.biggest.share), amount: formatAmount(f.biggest.total) }),
    },
    f.year
      ? {
          key: 'year',
          label: t('envelopesPage.figures.year'),
          value: formatAmountChange(f.year.change),
          negative: f.year.change < 0,
          hint: t('envelopesPage.figures.yearHint', { pct: formatChange(f.year.pct), date: formatDateLong(f.year.fromIso) }),
        }
      : { key: 'year', label: t('envelopesPage.figures.year'), value: '–', hint: t('envelopesPage.figures.yearNone') },
  ]
})
</script>
