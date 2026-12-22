<!-- Icône d'un patrimoine : une courbe pour le financier, une maison pour l'usage (`side`). Décorative : le nom est écrit ou annoncé à côté. -->
<template>
  <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path v-if="side === 'usage'" d="M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-5.5h4V20" />
    <path v-else d="M4 4v16h16M7.5 14.5l4-4.5 3 3L20 7" />
  </svg>
</template>

<script setup>
defineProps({ side: { type: String, required: true } })
</script>
