<!-- Dans le PDF du site seulement : les valeurs de « Ton plan », dont le formulaire (PlanForm.vue) n'y est pas. -->
<template>
  <ul v-if="pdfExport.running" class="mb-8 rounded-xl border border-line bg-accent-wash p-4 text-sm text-ink">
    <li v-for="group in groups" :key="group.key"><span class="font-semibold">{{ group.title }}</span> : {{ group.text }}</li>
  </ul>
</template>

<script setup>
import { usePlanSummary } from '../../composables/usePlanSummary.js'
import { pdfExport } from '../../lib/pdfExport.js'

const groups = usePlanSummary()
</script>
