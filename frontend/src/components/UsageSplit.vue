<!--
  Snapshot, sous « Ton patrimoine » : patrimoine financier et patrimoine d'usage (résidence, voiture…), brut ou net
  selon le bouton Brut / Net (lib/usageWealth.js). Les sous-types d'usage se cochent ici, parmi ceux de portfolio ; le
  choix est gardé sur le profil (usage_subtypes). Ils sont aussi laissés hors de l'écart à ta cible et de Target.
-->
<template>
  <div v-if="split" class="border-t border-line px-4 py-4 sm:px-6" data-testid="usage-split">
    <dl class="grid gap-4 sm:grid-cols-2">
      <div>
        <dt class="text-sm text-ink-2">{{ t('usageWealth.financial') }}</dt>
        <dd class="mt-0.5 text-xl font-bold tabular-nums text-ink">{{ formatAmount(split.financial) }}</dd>
        <dd class="text-sm text-ink-3">{{ t('usageWealth.financialHint') }}</dd>
      </div>
      <div>
        <dt class="text-sm text-ink-2">{{ t('usageWealth.usage') }}</dt>
        <dd class="mt-0.5 text-xl font-bold tabular-nums text-ink">{{ formatAmount(split.usage) }}</dd>
        <dd class="text-sm text-ink-3">
          {{ split.subtypes.length ? t('usageWealth.usageOf', { subtypes: split.subtypes.join(', ') }) : t('usageWealth.none') }}
        </dd>
      </div>
    </dl>

    <details class="mt-3 text-sm">
      <summary class="cursor-pointer font-semibold text-accent hover:text-accent-hover">{{ t('usageWealth.choose') }}</summary>
      <fieldset class="mt-2">
        <legend class="text-ink-2">{{ t('usageWealth.chooseLead') }}</legend>
        <div class="mt-2 flex flex-wrap gap-x-5 gap-y-2">
          <label v-for="name in subtypes" :key="name" class="inline-flex items-center gap-2 text-ink">
            <input
              type="checkbox"
              class="h-4 w-4 rounded border-line-strong text-accent focus-visible:ring-2 focus-visible:ring-accent"
              :checked="isUsage(name, usageSubtypes)"
              @change="toggle(name, $event.target.checked)"
            />
            {{ name }}
          </label>
        </div>
        <p v-if="usageSetting.error.value" role="alert" class="mt-2 text-danger">{{ usageSetting.error.value }}</p>
      </fieldset>
    </details>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatAmount } from '../lib/format.js'
import { isUsage, splitUsage, subtypesOf, toggleUsage, usageSetting, usageSubtypes } from '../lib/usageWealth.js'

const { t } = useI18n()

const props = defineProps({
  portfolio: { type: Object, required: true }, // table portfolio, déjà lue par la page
  mode: { type: String, default: 'net' }, // 'gross' ou 'net' (bouton Brut / Net)
})

const subtypes = computed(() => subtypesOf(props.portfolio))
// Sans colonne Sub Asset, rien à séparer : pas d'encart
const split = computed(() => (subtypes.value.length ? splitUsage(props.portfolio, usageSubtypes.value, props.mode) : null))

const toggle = (name, on) => usageSetting.set(toggleUsage(usageSubtypes.value, name, on))
</script>
