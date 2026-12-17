<!--
  Interrupteurs « Affiché / Masqué » des pages Chart visibility (/owner/charts), Simulation visibility
  (/owner/simulation), Models visibility (/owner/models) et Resources visibility (/owner/resources), propriétaire
  seulement. Une carte par groupe (une page du site), une ligne par élément (graphique, ou rubrique d'une page de
  Resources), et un bouton « Tout afficher » qui ne touche qu'aux éléments de cette page Admin.
  Les quatre pages partagent une seule liste, `session.hiddenCharts` (identifiants préfixés par la rubrique :
  lib/hiddenCharts.js) : chaque changement l'envoie entière, tout de suite (PUT /api/owner/charts/), et tout le site suit
  sans recharger. En cas d'échec, l'interrupteur revient à sa place et un message l'explique.

  Props :
  - title, intro : titre de la page et phrase d'introduction, déjà traduits ;
  - groups : [{ key, title, items: [{ id, title }] }] (lib/chartCatalog.js) ;
  - countKey : clé de traduction du compte (« {hidden} … masqués sur {total} »), countNoneKey : celle de « rien de masqué » ;
  - testid : préfixe des data-testid (owner-charts, owner-simulation…).
-->
<template>
  <div class="page-container py-10 sm:py-14">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-h2 text-ink">{{ title }}</h1>
        <p class="mt-2 max-w-2xl text-ink-2">{{ intro }}</p>
        <p class="mt-2 text-sm text-ink-3" aria-live="polite" :data-testid="`${testid}-count`">
          {{ hiddenCount ? t(countKey, { hidden: hiddenCount, total: allIds.length }, hiddenCount) : t(countNoneKey, { total: allIds.length }) }}
        </p>
      </div>
      <AppButton
        variant="secondary"
        size="sm"
        :disabled="busy || !hiddenCount"
        :aria-busy="busy"
        :data-testid="`${testid}-show-all`"
        @click="showAll"
      >
        {{ t('chartVisibility.showAll') }}
      </AppButton>
    </div>

    <p v-if="error" role="alert" class="mt-6 rounded-lg border border-danger-line bg-danger-wash p-4 text-sm text-danger">
      {{ error }}
    </p>

    <div class="mt-8 grid gap-4 md:grid-cols-2">
      <section
        v-for="group in groups"
        :key="group.key"
        class="rounded-xl border border-line bg-paper p-4 shadow-soft"
        :aria-labelledby="`${testid}-${group.key}-titre`"
        :data-testid="`${testid}-${group.key}`"
      >
        <h2 :id="`${testid}-${group.key}-titre`" class="font-semibold text-ink">{{ group.title }}</h2>
        <ul class="mt-2 divide-y divide-line">
          <li v-for="item in group.items" :key="item.id">
            <button
              type="button"
              role="switch"
              :aria-checked="isShown(item.id)"
              :disabled="busy"
              class="flex min-h-11 w-full items-center justify-between gap-4 py-2 text-left text-sm text-ink disabled:opacity-60"
              :data-testid="`switch-${item.id}`"
              @click="toggle(item.id)"
            >
              <span class="min-w-0">
                <span class="block">{{ item.title }}</span>
                <span class="block text-xs text-ink-3">
                  {{ isShown(item.id) ? t('chartVisibility.shown') : t('chartVisibility.hidden') }}
                </span>
              </span>
              <span :class="[TRACK, isShown(item.id) ? 'bg-accent' : 'bg-line-strong']" aria-hidden="true">
                <span :class="[KNOB, isShown(item.id) ? 'translate-x-4' : '']" />
              </span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from './ui/AppButton.vue'
import { saveHiddenCharts } from '../lib/api.js'
import { session } from '../lib/auth.js'

const props = defineProps({
  title: { type: String, required: true },
  intro: { type: String, required: true },
  groups: { type: Array, required: true },
  countKey: { type: String, required: true },
  countNoneKey: { type: String, required: true },
  testid: { type: String, required: true },
})

const { t } = useI18n()

const TRACK = 'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors'
const KNOB = 'h-4 w-4 rounded-full bg-paper shadow-soft transition-transform motion-reduce:transition-none'

const busy = ref(false)
const error = ref('')

const allIds = computed(() => props.groups.flatMap((group) => group.items.map((item) => item.id)))
const isShown = (id) => !session.hiddenCharts.includes(id)
const hiddenCount = computed(() => allIds.value.filter((id) => !isShown(id)).length)

/** Enregistre la liste des masqués ; l'affichage suit tout de suite, et revient en arrière si le serveur refuse. */
async function store(hidden) {
  const before = session.hiddenCharts
  session.hiddenCharts = hidden
  busy.value = true
  error.value = ''
  try {
    session.hiddenCharts = (await saveHiddenCharts(hidden)).hidden ?? hidden
  } catch (err) {
    session.hiddenCharts = before
    error.value = t('chartVisibility.saveFailed', { reason: err.message })
  } finally {
    busy.value = false
  }
}

const toggle = (id) =>
  store(isShown(id) ? [...session.hiddenCharts, id] : session.hiddenCharts.filter((item) => item !== id))

/** Tout afficher : seulement les éléments de cette page Admin ; ceux des autres restent masqués. */
const showAll = () => store(session.hiddenCharts.filter((id) => !allIds.value.includes(id)))
</script>
