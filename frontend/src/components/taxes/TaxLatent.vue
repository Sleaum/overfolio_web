<!--
  Page Taxes : l'impôt si tu vendais (ou retirais) tout aujourd'hui, enveloppe par enveloppe (latentTax de
  lib/taxes/estimate.js), avec la règle appliquée ou ce qui manque pour le calculer. Rien de tout cela n'est dû.
-->
<template>
  <section v-if="items.length" aria-labelledby="titre-impot-latent" class="rounded-xl border border-line bg-paper shadow-soft" data-testid="tax-latent">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-impot-latent" class="text-h3 text-ink">{{ t('taxes.latent.title') }}</h2>
      <p class="mt-1 text-sm text-ink-2">{{ t('taxes.latent.lead') }}</p>
    </div>
    <ul class="divide-y divide-line">
      <li v-for="item in items" :key="`${item.kind}-${item.name}`" class="flex items-baseline justify-between gap-x-6 px-4 py-3 sm:px-6" data-testid="tax-latent-line">
        <div class="min-w-0">
          <p class="font-semibold text-ink">{{ item.name || t('taxes.latent.noEnvelope') }}</p>
          <p class="text-sm text-ink-2">{{ t(`taxes.kinds.${item.kind}`) }}<template v-if="item.reason">{{ ` · ${t(`taxes.reasons.${item.reason}`)}` }}</template></p>
        </div>
        <div class="shrink-0 text-right">
          <p class="font-semibold tabular-nums text-ink">{{ item.tax === null ? t('taxes.latent.notComputed') : euros(item.tax) }}</p>
          <p v-if="item.gain !== null" class="text-sm tabular-nums text-ink-2">{{ t('taxes.latent.gain', { amount: euros(item.gain) }) }}</p>
        </div>
      </li>
    </ul>
    <p class="border-t border-line px-4 py-3 text-sm text-ink-3 sm:px-6">{{ t('taxes.latent.note') }}</p>
  </section>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { euros } from '../../lib/taxes/text.js'

defineProps({ items: { type: Array, required: true } })
const { t } = useI18n()
</script>
