<!--
  « Ton patrimoine, enfin lisible » : la feuille reste la source, puis ce que montre chaque page, une phrase chacune, en
  trois groupes (Charts : où tu en es, Plan : où tu vas, Explore : ce qui se passe autour). Du texte seulement.
  Noms des rubriques et des pages : ceux des menus, toujours en anglais (i18n/menu.js).
-->
<template>
  <section aria-labelledby="titre-avantages" class="section-y">
    <div class="page-container">
      <h2 id="titre-avantages" class="max-w-2xl text-h2 text-ink">{{ t('home.benefits.title') }}</h2>

      <h3 class="mt-10 text-h3 text-ink">{{ t('home.benefits.source.title') }}</h3>
      <p class="mt-2 max-w-2xl text-ink-2">{{ t('home.benefits.source.text') }}</p>

      <div class="mt-12 grid grid-cols-1 gap-x-10 gap-y-12 lg:grid-cols-3">
        <div v-for="group in GROUPS" :key="group.key" :data-testid="`benefits-${group.key}`">
          <h3 class="border-b border-line pb-3 text-h3 text-ink">
            {{ MENU_NAMES[group.key] }}
            <span class="block text-base font-normal text-ink-2">{{ t(`home.benefits.${group.key}.title`) }}</span>
          </h3>
          <dl class="mt-5 space-y-5">
            <div v-for="page in group.pages" :key="page.key">
              <dt class="font-semibold text-ink">{{ page.name }}</dt>
              <dd class="mt-0.5 text-ink-2">{{ t(`home.benefits.${group.key}.${page.key}`) }}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { MENU_NAMES } from '../../i18n/menu.js'

const { t } = useI18n()

// Textes : rubrique home.benefits de i18n/*.json, une clé par page. `name` : nom de la page dans son menu
const page = (key, menu = key) => ({ key, name: MENU_NAMES[menu] })
const GROUPS = [
  { key: 'charts', pages: ['snapshot', 'flow', 'performance', 'strategy', 'envelopes', 'budget'].map((key) => page(key)) },
  { key: 'plan', pages: ['yourPlan', 'projection', 'risk'].map((key) => page(key)) },
  { key: 'explore', pages: [page('macro', 'macroSection'), page('resources')] },
]
</script>
