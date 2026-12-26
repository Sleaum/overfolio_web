<!--
  Liste d'alertes d'un bilan (Annual review, Month review) : une phrase par alerte, avec l'en-tête des alertes de Snapshot
  (fix:, warn:, info:), et un lien facultatif vers l'endroit où corriger. Une alerte `seenable` a un bouton « Vu ». Sans alerte,
  la phrase `none`. Contenu sous la liste (ce qui est vérifié…) : emplacement par défaut.
-->
<template>
  <section :aria-labelledby="titleId" class="rounded-xl border border-line bg-paper shadow-soft" :data-testid="`${testid}s`">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 :id="titleId" class="text-h3 text-ink">{{ title }}</h2>
      <p class="mt-1 text-sm text-ink-3">{{ lead }}</p>
    </div>
    <p v-if="!alerts.length" class="px-4 py-4 text-ink-2 sm:px-6" :data-testid="`${testid}s-none`">{{ none }}</p>
    <ul v-else class="divide-y divide-line">
      <li v-for="alert in alerts" :key="alert.id" class="px-4 py-3 sm:px-6" :data-testid="`${testid}-${alert.key}`">
        <p class="break-words text-ink">
          <code class="mr-1 font-mono text-sm font-semibold" :class="TAG_COLORS[alert.tag]" :title="t(`monthAlerts.tags.${alert.tag}`)">{{ alert.tag }}:</code>
          <span class="sr-only">{{ t(`monthAlerts.tags.${alert.tag}`) }}.</span>
          {{ alert.text }}
          <a v-if="alert.hash" :href="alert.hash" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ alert.link }}</a>
          <router-link v-else-if="alert.to" :to="alert.to" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ alert.link }}</router-link>
          <button
            v-if="alert.seenable"
            type="button"
            class="ml-3 text-sm text-ink-3 underline-offset-4 hover:text-ink hover:underline"
            :title="t('monthAlerts.seenHint')"
            :aria-label="t('monthAlerts.seenLabel', { alert: alert.text })"
            @click="emit('seen', alert)"
          >
            {{ t('monthAlerts.seen') }}
          </button>
        </p>
      </li>
    </ul>
    <slot />
  </section>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const emit = defineEmits(['seen'])

defineProps({
  title: { type: String, required: true },
  lead: { type: String, required: true },
  none: { type: String, required: true }, // phrase affichée sans alerte
  alerts: { type: Array, required: true }, // [{ id, key, tag, text, to?, hash?, link?, seenable? }]
  titleId: { type: String, required: true },
  testid: { type: String, required: true }, // « year-alert » : year-alerts, year-alert-<clé>
})

const TAG_COLORS = { fix: 'text-danger', warn: 'text-warning', info: 'text-accent' }
</script>
