<!-- Case de la déclaration de revenus (« 1AJ »), en badge à côté d'un libellé. -->
<template>
  <span class="whitespace-nowrap rounded border border-line-strong bg-wash px-1.5 py-0.5 text-xs font-semibold tabular-nums text-ink-2" :title="t('taxes.form.codeTitle', { code })">{{ code }}</span>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

defineProps({ code: { type: String, required: true } })
const { t } = useI18n()
</script>
