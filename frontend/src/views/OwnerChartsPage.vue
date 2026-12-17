<!--
  Page « Chart visibility » (/owner/charts) : propriétaire du site seulement. Chaque graphique de la rubrique Charts,
  page par page (catalogue : lib/chartCatalog.js), avec un interrupteur « affiché / masqué ». Un graphique masqué
  disparaît pour tous les comptes, propriétaire compris : de sa page, de sa page /charts/<slug>, du menu (Budget)
  et du PDF de tout le site. Chaque changement s'enregistre tout de suite (PUT /api/owner/charts/) ; en cas d'échec,
  l'interrupteur revient à sa place et un message l'explique.
  Garde du routeur : lib/access.js ; le serveur refuse de toute façon les autres comptes (403 owner_required).
-->
<template>
  <div class="page-container py-10 sm:py-14">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-h2 text-ink">{{ t('pages.ownerCharts') }}</h1>
        <p class="mt-2 max-w-2xl text-ink-2">{{ t('chartVisibility.intro') }}</p>
        <p class="mt-2 text-sm text-ink-3" aria-live="polite" data-testid="owner-charts-count">
          {{
            hiddenCount
              ? t('chartVisibility.count', { hidden: hiddenCount, total: ALL_CHART_IDS.length }, hiddenCount)
              : t('chartVisibility.countNone', { total: ALL_CHART_IDS.length })
          }}
        </p>
      </div>
      <AppButton
        variant="secondary"
        size="sm"
        :disabled="busy || !hiddenCount"
        :aria-busy="busy"
        data-testid="owner-charts-show-all"
        @click="save([])"
      >
        {{ t('chartVisibility.showAll') }}
      </AppButton>
    </div>

    <p v-if="error" role="alert" class="mt-6 rounded-lg border border-danger-line bg-danger-wash p-4 text-sm text-danger">
      {{ error }}
    </p>

    <div class="mt-8 grid gap-4 md:grid-cols-2">
      <section
        v-for="page in CHART_CATALOG"
        :key="page.key"
        class="rounded-xl border border-line bg-paper p-4 shadow-soft"
        :aria-labelledby="`visibilite-${page.key}`"
        :data-testid="`owner-charts-${page.key}`"
      >
        <h2 :id="`visibilite-${page.key}`" class="font-semibold text-ink">{{ page.title }}</h2>
        <ul class="mt-2 divide-y divide-line">
          <li v-for="chart in page.charts" :key="chart.id">
            <button
              type="button"
              role="switch"
              :aria-checked="isChartVisible(chart.id)"
              :disabled="busy"
              class="flex min-h-11 w-full items-center justify-between gap-4 py-2 text-left text-sm text-ink disabled:opacity-60"
              :data-testid="`chart-switch-${chart.id}`"
              @click="toggle(chart.id)"
            >
              <span class="min-w-0">
                <span class="block">{{ chart.title }}</span>
                <span class="block text-xs text-ink-3">
                  {{ isChartVisible(chart.id) ? t('chartVisibility.shown') : t('chartVisibility.hidden') }}
                </span>
              </span>
              <span :class="[TRACK, isChartVisible(chart.id) ? 'bg-accent' : 'bg-line-strong']" aria-hidden="true">
                <span :class="[KNOB, isChartVisible(chart.id) ? 'translate-x-4' : '']" />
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
import AppButton from '../components/ui/AppButton.vue'
import { saveHiddenCharts } from '../lib/api.js'
import { session } from '../lib/auth.js'
import { ALL_CHART_IDS, CHART_CATALOG } from '../lib/chartCatalog.js'
import { isChartVisible } from '../lib/hiddenCharts.js'

const { t } = useI18n()

const TRACK = 'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors'
const KNOB = 'h-4 w-4 rounded-full bg-paper shadow-soft transition-transform motion-reduce:transition-none'

const busy = ref(false)
const error = ref('')

const hiddenCount = computed(() => ALL_CHART_IDS.filter((id) => !isChartVisible(id)).length)

/** Enregistre la liste des masqués ; l'affichage suit tout de suite, et revient en arrière si le serveur refuse. */
async function save(hidden) {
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
  save(isChartVisible(id) ? [...session.hiddenCharts, id] : session.hiddenCharts.filter((item) => item !== id))
</script>
