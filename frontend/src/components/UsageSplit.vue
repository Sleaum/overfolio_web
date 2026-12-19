<!--
  Snapshot, dans le bloc « Ton patrimoine » (ancre #patrimoine-usage) : le patrimoine financier et le patrimoine
  d'usage (résidence, voiture…), chacun avec son anneau par type d'actif (lib/usageRings.js), brut ou net selon le
  bouton ; puis le choix, toujours visible, des sous-types qui comptent comme usage (boutons à cocher). Le choix est
  gardé sur le profil (usage_subtypes) et sert aussi à l'écart à ta cible, aux alertes, à Models > Target et à
  Annual review. Les montants et la barre sont en tête du bloc (UsageSummary.vue).
-->
<template>
  <section
    v-if="data"
    id="patrimoine-usage"
    aria-labelledby="titre-patrimoine-usage"
    class="scroll-mt-24 border-t border-line px-4 py-5 sm:px-6"
    data-testid="usage-split"
  >
    <h3 id="titre-patrimoine-usage" class="text-base font-semibold text-ink">{{ t('usageWealth.title') }}</h3>
    <p class="mt-1 max-w-3xl text-sm text-ink-2">{{ t('usageWealth.lead') }}</p>

    <!-- Un anneau pour chacun, par type d'actif (les couleurs de l'anneau du bloc) -->
    <div v-if="props.rings" class="mt-5 grid gap-8 md:grid-cols-2">
      <div v-for="ring in ringList" :key="ring.key" class="min-w-0" :data-testid="`usage-ring-${ring.key}`">
        <h4 class="flex items-center gap-2 font-semibold text-ink">
          <span class="h-2.5 w-2.5 shrink-0 rounded-sm" :class="ring.swatch" aria-hidden="true"></span>
          {{ ring.title }}
        </h4>
        <AssetRing
          v-if="ring.ring"
          class="mt-2"
          :parts="ring.ring.parts"
          :total="ring.ring.total"
          :caption="ring.title"
          :details="ring.ring.details"
          :height="260"
          :list-label="ring.title"
          stacked
        />
        <p v-else class="mt-2 rounded-lg bg-wash px-4 py-6 text-center text-sm text-ink-2">{{ ring.empty }}</p>
      </div>
    </div>

    <!-- Ce qui compte comme usage : visible, un bouton par sous-type de portfolio -->
    <div class="mt-6 rounded-lg border border-line bg-wash p-4">
      <h4 id="titre-choix-usage" class="font-semibold text-ink">{{ t('usageWealth.chooseTitle') }}</h4>
      <p class="mt-1 text-sm text-ink-2">{{ t('usageWealth.chooseLead') }}</p>
      <div role="group" aria-labelledby="titre-choix-usage" class="mt-3 flex flex-wrap gap-2" data-testid="usage-choices">
        <button
          v-for="name in subtypes"
          :key="name"
          type="button"
          class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
          :class="isUsage(name, usageSubtypes) ? 'border-accent bg-accent text-on-accent' : 'border-line-strong bg-paper text-ink hover:border-accent'"
          :aria-pressed="isUsage(name, usageSubtypes)"
          @click="toggle(name, !isUsage(name, usageSubtypes))"
        >
          <span aria-hidden="true">{{ isUsage(name, usageSubtypes) ? '✓' : '+' }}</span>
          {{ name }}
        </button>
      </div>
      <p v-if="usageSetting.error.value" role="alert" class="mt-2 text-sm text-danger">{{ usageSetting.error.value }}</p>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AssetRing from './AssetRing.vue'
import { usageRings } from '../lib/usageRings.js'
import { isUsage, subtypesOf, toggleUsage, usageSetting, usageSubtypes } from '../lib/usageWealth.js'

const { t } = useI18n()

const props = defineProps({
  portfolio: { type: Object, required: true }, // table portfolio, déjà lue par la page
  mode: { type: String, default: 'net' }, // 'gross' ou 'net' (bouton Brut / Net)
  // Anneaux affichés (vue Graphique du bloc) ; en vue Tableau, seul le choix reste
  rings: { type: Boolean, default: true },
})

const subtypes = computed(() => subtypesOf(props.portfolio))
// Sans colonne Sub Asset, rien à séparer : pas d'encart
const data = computed(() => (subtypes.value.length ? usageRings(props.portfolio, usageSubtypes.value, props.mode) : null))

const ringList = computed(() => [
  { key: 'financial', title: t('usageWealth.financial'), swatch: 'bg-accent', ring: data.value?.rings.financial, empty: t('usageWealth.financialEmpty') },
  { key: 'usage', title: t('usageWealth.usage'), swatch: 'bg-ink-3', ring: data.value?.rings.usage, empty: t('usageWealth.noneChosen') },
])

const toggle = (name, on) => usageSetting.set(toggleUsage(usageSubtypes.value, name, on))
</script>
