<!--
  Une page de la rubrique Resources : les ressources d'un actif (route.meta.asset), par format (livres, vidéos,
  plateformes, logiciels, sites), et pour Alternatives par sous-partie (objets de collection, droits d'auteur).
  Le propriétaire peut masquer une rubrique (format) pour tous : page Resources visibility (lib/chartCatalog.js).
  Filtres : format, niveau, langue de la ressource. Liens externes dans un nouvel onglet, sans lien d'affiliation.
  Données et descriptions : lib/resources.js, rubrique `resources` des fichiers de langue.
-->
<template>
  <div>
    <h1 class="text-h2 text-ink">{{ t(`resources.assets.${asset}.title`) }}</h1>
    <p class="mt-2 max-w-3xl text-ink-2">{{ t(`resources.assets.${asset}.intro`) }}</p>

    <p v-if="asset === 'derivatives'" role="note" class="mt-4 max-w-3xl rounded-lg border border-danger-line bg-danger-wash p-3 text-sm text-danger">
      {{ t('resources.derivativesWarning') }}
    </p>
    <p v-if="asset === 'alternatives'" role="note" class="mt-4 max-w-3xl rounded-lg border border-line bg-wash p-3 text-sm text-ink-2">
      {{ t('resources.alternativesWarning') }}
    </p>
    <p v-if="asset === 'taxes'" class="mt-4 text-sm">
      <router-link to="/charts/envelopes" class="text-accent hover:underline">{{ t('resources.envelopesLink') }}</router-link>
    </p>

    <!-- Filtres -->
    <div class="mt-6 flex flex-wrap items-end gap-3" role="group" :aria-label="t('resources.filtersLabel')">
      <label class="flex flex-col gap-1 text-sm text-ink-2">
        {{ t('resources.format') }}
        <AppSelect v-model="format" data-testid="resources-format">
          <option value="">{{ t('resources.allFormats') }}</option>
          <option v-for="key in availableFormats" :key="key" :value="key">{{ t(`resources.formats.${key}`) }}</option>
        </AppSelect>
      </label>
      <label class="flex flex-col gap-1 text-sm text-ink-2">
        {{ t('resources.level') }}
        <AppSelect v-model="level" data-testid="resources-level">
          <option value="">{{ t('resources.allLevels') }}</option>
          <option v-for="key in RESOURCE_LEVELS" :key="key" :value="key">{{ t(`resources.levels.${key}`) }}</option>
        </AppSelect>
      </label>
      <label class="flex flex-col gap-1 text-sm text-ink-2">
        {{ t('resources.lang') }}
        <AppSelect v-model="lang" data-testid="resources-lang">
          <option value="">{{ t('resources.allLangs') }}</option>
          <option v-for="key in RESOURCE_LANGS" :key="key" :value="key">{{ t(`resources.langs.${key}`) }}</option>
        </AppSelect>
      </label>
      <button
        v-if="format || level || lang"
        type="button"
        class="h-10 rounded-lg px-3 text-sm font-medium text-accent hover:bg-wash"
        @click="clearFilters"
      >
        {{ t('resources.reset') }}
      </button>
      <span class="ml-auto self-center text-sm text-ink-3">{{ t('resources.count', { count: formatNumber(total) }) }}</span>
    </div>

    <!-- Ressources -->
    <p v-if="!sections.length" class="mt-8 text-ink-3">{{ t('resources.empty') }}</p>
    <template v-for="(section, index) in sections" :key="`${section.group}-${section.format}`">
      <h2 v-if="section.group && section.group !== sections[index - 1]?.group" class="mt-10 text-h3 text-ink">
        {{ t(`resources.groups.${section.group}`) }}
      </h2>
      <section class="mt-8" :aria-labelledby="`res-${section.group}-${section.format}`">
        <h3 :id="`res-${section.group}-${section.format}`" class="text-lg font-semibold text-ink">
          {{ t(`resources.formats.${section.format}`) }}
        </h3>
        <ul class="mt-3 grid gap-3 md:grid-cols-2">
          <li v-for="item in section.items" :key="item.id" class="flex flex-col rounded-xl border border-line bg-paper p-4 shadow-soft">
            <a
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              class="font-semibold text-ink hover:text-accent hover:underline"
              :aria-label="`${item.title} (${t('resources.newTab')})`"
            >
              {{ item.title }}
              <span aria-hidden="true" class="text-ink-3">↗</span>
            </a>
            <p v-if="item.author" class="text-sm text-ink-3">{{ item.author }}</p>
            <p class="mt-2 flex-1 text-sm text-ink-2">{{ t(`resources.items.${item.id}`) }}</p>
            <p class="mt-3 flex flex-wrap gap-1.5 text-xs">
              <span v-if="item.level" class="rounded-md border border-line bg-wash px-1.5 py-px text-ink-2">
                {{ t(`resources.levels.${item.level}`) }}
              </span>
              <span class="rounded-md border border-line bg-wash px-1.5 py-px text-ink-2">{{ t(`resources.langs.${item.lang}`) }}</span>
            </p>
          </li>
        </ul>
      </section>
    </template>

    <p class="mt-10 max-w-3xl border-t border-line pt-4 text-xs text-ink-3">{{ t('resources.disclaimer') }}</p>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import AppSelect from '../components/ui/AppSelect.vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { formatNumber } from '../lib/format.js'
import { RESOURCE_FORMATS, RESOURCE_LANGS, RESOURCE_LEVELS, resourcesFor, sectionsFor } from '../lib/resources.js'
import { isChartVisible, resourceSectionId } from '../lib/hiddenCharts.js'

const { t } = useI18n()
const route = useRoute()

const asset = computed(() => route.meta.asset)
const format = ref('')
const level = ref('')
const lang = ref('')

// Filtres remis à zéro en changeant d'actif
watch(asset, () => clearFilters())

function clearFilters() {
  format.value = ''
  level.value = ''
  lang.value = ''
}

const filters = computed(() => ({ format: format.value, level: level.value, lang: lang.value }))
// Rubriques (formats) masquées pour tous par le propriétaire (page Resources visibility, lib/hiddenCharts.js)
const shownFormat = (key) => isChartVisible(resourceSectionId(asset.value, key))
const sections = computed(() => sectionsFor(asset.value, filters.value).filter((section) => shownFormat(section.format)))
const total = computed(() => resourcesFor(asset.value, filters.value).filter((item) => shownFormat(item.format)).length)
// Seuls les formats présents et affichés sur la page sont proposés
const availableFormats = computed(() =>
  RESOURCE_FORMATS.filter((key) => shownFormat(key) && resourcesFor(asset.value, { format: key }).length),
)
</script>
