<!--
  Repère « maintenant » (losange plein, bleu) ou « cible » (losange évidé, violet) devant un titre : la même paire sur
  tout le site (lib/theme.js, couleurs `accent` et `goal`). Décoratif : le texte à côté dit déjà lequel des deux.
-->
<template>
  <span class="mr-1.5 inline-block h-2.5 w-2.5 rotate-45 border-2" :class="goal ? 'border-goal' : 'border-accent bg-accent'" aria-hidden="true" />
</template>

<script setup>
defineProps({ goal: { type: Boolean, default: false } })
</script>
