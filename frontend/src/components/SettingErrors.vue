<!--
  En bas à gauche de l'écran : un réglage du menu du compte (mode clair / sombre, devise d'affichage, langue, Privacy) que le serveur a
  refusé d'enregistrer sur le profil. Le choix est déjà revenu à la valeur enregistrée (lib/profileSetting.js) ; ce
  message dit pourquoi. Il disparaît au prochain choix réussi du même réglage, ou avec le bouton Fermer.
  En bas à droite : la progression de l'export PDF (PdfProgress.vue).
-->
<template>
  <div
    v-if="shown.length"
    class="fixed bottom-[calc(1rem+var(--bottom-bar))] left-4 z-[60] w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-danger-line bg-danger-wash p-4 shadow-lift"
    role="alert"
    data-testid="setting-errors"
  >
    <div class="flex items-start justify-between gap-3 text-sm text-ink">
      <ul class="space-y-1">
        <li v-for="item in shown" :key="item.key">{{ t(`settingErrors.${item.key}`, { error: item.error }) }}</li>
      </ul>
      <button
        type="button"
        class="shrink-0 rounded-md px-2 py-1 font-medium text-ink-2 underline hover:text-ink"
        @click="dismiss"
      >
        {{ t('settingErrors.close') }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { themeSetting } from '../composables/useTheme.js'
import { displayCurrencySetting } from '../lib/displayCurrency.js'
import { privacySetting } from '../lib/privacy.js'
import { languageSetting } from '../lib/language.js'

const { t } = useI18n()

const SETTINGS = [
  { key: 'theme', setting: themeSetting },
  { key: 'currency', setting: displayCurrencySetting },
  { key: 'privacy', setting: privacySetting },
  { key: 'language', setting: languageSetting },
]

// Messages fermés : un nouveau message (autre texte) s'affiche de nouveau
const dismissed = ref(new Set())
const current = computed(() =>
  SETTINGS.map(({ key, setting }) => ({ key, error: setting.error.value })).filter((item) => item.error),
)
const shown = computed(() => current.value.filter((item) => !dismissed.value.has(`${item.key}:${item.error}`)))

function dismiss() {
  dismissed.value = new Set([...dismissed.value, ...current.value.map((item) => `${item.key}:${item.error}`)])
}
</script>
