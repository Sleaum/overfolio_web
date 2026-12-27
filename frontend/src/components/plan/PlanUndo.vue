<!--
  « Enregistré · Annuler » : en bas de l'écran sur les pages de Plan qui dépendent de ton plan (PlanLayout.vue), après
  chaque changement (lib/planHistory.js). « Annuler » remonte un changement à la fois ; le chiffre dit combien il en
  reste. La croix ferme la barre jusqu'au prochain changement. Hors du PDF.
-->
<template>
  <div class="pointer-events-none fixed inset-x-4 bottom-[calc(1rem+var(--bottom-bar))] z-40 flex justify-center" data-pdf-ignore>
    <div
      v-if="planStatus.status"
      class="pointer-events-auto flex max-w-full items-center gap-3 rounded-xl border border-line-strong bg-paper py-2 pl-4 pr-2 text-sm shadow-lift"
      data-testid="plan-undo-bar"
    >
      <p role="status" :class="planStatus.status === 'failed' ? 'text-danger' : 'text-ink'">
        <span class="font-semibold">{{ t(`planBar.undo.${planStatus.status}`) }}</span>
        <span v-if="planStatus.group" class="text-ink-2"> · {{ groupName }}</span>
      </p>
      <AppButton v-if="undoCount" variant="secondary" size="sm" :disabled="planStatus.status === 'saving'" data-testid="plan-undo" @click="undoLast">
        {{ undoCount > 1 ? t('planBar.undo.actionCount', { count: undoCount }) : t('planBar.undo.action') }}
      </AppButton>
      <button
        type="button"
        class="rounded-lg px-2 py-1 text-ink-2 hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        :aria-label="t('planBar.undo.close')"
        data-testid="plan-undo-close"
        @click="hideStatus"
      >
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../ui/AppButton.vue'
import { hideStatus, planStatus, undoCount, undoLast } from '../../lib/planHistory.js'

const { t } = useI18n()
const groupName = computed(() => (planStatus.value.group === 'target' ? t('targetPage.settings.title') : t(`planBar.groups.${planStatus.value.group}`)))
</script>
