<!--
  Page Taxes : ventes repérées dans history pour l'année (lib/taxes/sales.js). Pour chacune : période, quantité, prix de
  vente et gain au plus bas et au plus haut, avertissements, et « Ce n'est pas une vente » (gardé sur le profil).
-->
<template>
  <section aria-labelledby="titre-impot-ventes" class="rounded-xl border border-line bg-paper shadow-soft" data-testid="tax-sales">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-impot-ventes" class="text-h3 text-ink">{{ t('taxes.sales.title', { year }) }}</h2>
      <p class="mt-1 text-sm text-ink-2">{{ t('taxes.sales.lead') }}</p>
      <p v-if="loading" class="mt-1 text-sm text-ink-3" role="status">{{ t('taxes.sales.loading') }}</p>
    </div>
    <p v-if="!sales.length" class="px-4 py-5 text-ink-2 sm:px-6">{{ t('taxes.sales.none') }}</p>
    <ul v-else class="divide-y divide-line">
      <li v-for="sale in shown" :key="sale.id" class="px-4 py-4 sm:px-6" :class="{ 'bg-wash': isIgnored(sale) }" data-testid="tax-sale">
        <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <p class="min-w-0 font-semibold text-ink">
            {{ sale.name }}<span v-if="sale.envelope" class="font-normal text-ink-3">{{ ` · ${sale.envelope}` }}</span>
          </p>
          <p class="tabular-nums" :class="isIgnored(sale) ? 'text-ink-3' : 'font-semibold text-ink'">
            {{ isIgnored(sale) ? t('taxes.sales.ignored') : sale.gain ? t('taxes.sales.gain', { range: euroRange(sale.gain, true) }) : t('taxes.sales.unknown') }}
          </p>
        </div>
        <p class="mt-1 text-sm text-ink-2">
          {{ t('taxes.sales.detail', { from: formatDateLong(sale.from), to: formatDateLong(sale.to), quantity: formatQuantity(sale.quantity), range: euroRange(sale.proceeds) }) }}
        </p>
        <ul v-if="sale.flags.length && !isIgnored(sale)" class="mt-2 space-y-1 text-sm text-ink-2">
          <li v-for="flag in sale.flags" :key="flag"><span class="font-semibold text-ink">{{ t('taxes.sales.check') }}</span> {{ t(`taxes.flags.${flag}`) }}</li>
        </ul>
        <button
          type="button"
          class="mt-2 text-sm font-semibold text-accent underline underline-offset-4 hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          data-pdf-ignore
          data-testid="tax-sale-ignore"
          @click="setIgnored(sale.id, !isIgnored(sale))"
        >
          {{ t(isIgnored(sale) ? 'taxes.sales.restore' : 'taxes.sales.ignore') }}
        </button>
      </li>
    </ul>
    <div v-if="sales.length > LIMIT" class="border-t border-line px-4 py-3 sm:px-6">
      <AppButton variant="secondary" size="sm" @click="all = !all">{{ all ? t('taxes.sales.less') : t('taxes.sales.more', { count: sales.length }) }}</AppButton>
    </div>
    <div class="space-y-1 border-t border-line px-4 py-3 text-sm text-ink-3 sm:px-6">
      <p>{{ t('taxes.sales.limits') }}</p>
      <p v-if="unmeasured.length">{{ t('taxes.sales.unmeasured', { names: unmeasured.join(', ') }) }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../ui/AppButton.vue'
import { formatDateLong, formatQuantity } from '../../lib/format.js'
import { euroRange } from '../../lib/taxes/text.js'
import { setIgnored, taxSettings } from '../../lib/taxSettings.js'

const props = defineProps({
  sales: { type: Array, required: true },
  year: { type: String, required: true },
  loading: { type: Boolean, default: false }, // cours des mois de vente en cours de lecture
  unmeasured: { type: Array, default: () => [] },
})
const { t } = useI18n()
const LIMIT = 10
const all = ref(false)
const shown = computed(() => (all.value ? props.sales : props.sales.slice(0, LIMIT)))
const isIgnored = (sale) => taxSettings.value.ignored.includes(sale.id)
</script>
