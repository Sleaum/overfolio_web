<!--
  Rangée de chiffres clés en tête de page, la même partout (Flow, Envelopes, Strategy, Volatility ; Performance et
  Monte Carlo ont la même forme) : un titre, une phrase, puis des cases (libellé, chiffre, une ligne d'aide), en 2 × 2
  sur téléphone, puis quatre (ou trois) sur grand écran. `items` : [{ key, label, value, hint, negative }] ; un montant y
  arrive déjà écrit par lib/format.js (masqué par Privacy).
-->
<template>
  <section v-if="items.length" :aria-labelledby="titleId" class="rounded-xl border border-line bg-paper shadow-soft" :data-testid="testid">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 :id="titleId" class="text-h3 text-ink">{{ title }}</h2>
      <p v-if="lead" class="mt-1 text-sm text-ink-2">{{ lead }}</p>
    </div>
    <dl class="grid grid-cols-2 gap-3 p-4 sm:gap-4 sm:p-6" :class="{ 'lg:grid-cols-4': items.length >= 4, 'lg:grid-cols-3': items.length === 3 }">
      <div v-for="item in items" :key="item.key" class="min-w-0 rounded-lg border border-line bg-wash p-3 sm:p-4" :data-testid="`${testid}-${item.key}`">
        <dt class="text-sm text-ink-2">{{ item.label }}</dt>
        <dd class="mt-1 break-words text-xl font-bold tabular-nums sm:text-2xl" :class="item.negative ? 'text-danger' : 'text-ink'">{{ item.value }}</dd>
        <dd v-if="item.hint" class="mt-1 text-xs text-ink-3 sm:text-sm">{{ item.hint }}</dd>
      </div>
    </dl>
    <slot />
  </section>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  lead: { type: String, default: '' },
  items: { type: Array, required: true },
  titleId: { type: String, required: true }, // id du titre (aria-labelledby), unique dans la page
  testid: { type: String, default: 'key-figures' },
})
</script>
