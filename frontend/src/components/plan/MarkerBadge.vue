<!-- Pastille d'un repère ①②③④ de Your plan : même rond que sur le graphique (PlanMarkers.vue), devant son nom et son champ. -->
<template>
  <span class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 border-accent bg-paper text-xs font-bold leading-none text-accent">{{ n }}</span>
</template>

<script setup>
defineProps({
  n: { type: Number, required: true },
})
</script>
