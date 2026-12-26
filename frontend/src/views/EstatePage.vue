<!--
  Plan > Estate (/plan/estate, PlanLayout.vue) : page à venir, un paragraphe dit à quoi elle servira. Les calculs déjà
  écrits et testés (lib/estate*.js, lib/estate/countries) l'attendent, comme les réglages gardés sur le profil (estate).
-->
<template>
  <section class="max-w-3xl rounded-xl border border-line bg-paper p-5 shadow-soft sm:p-6" data-testid="estate-soon">
    <span class="rounded-full border border-accent px-2 py-0.5 text-xs font-semibold text-accent">{{ t('estateSoon.badge') }}</span>
    <p class="mt-4 text-ink-2">{{ t('estateSoon.text') }}</p>
  </section>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>
