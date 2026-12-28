<!-- Icône d'une rubrique du menu principal (`icon` de lib/mainMenu.js) : barre du bas des téléphones et en-tête. Taille : classe h-/w-. -->
<template>
  <svg viewBox="0 0 24 24" class="shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="icon" />
  </svg>
</template>

<script setup>
defineProps({
  icon: { type: String, required: true },
})
</script>
