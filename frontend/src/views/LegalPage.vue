<!--
  Pages légales : /legal, /privacy et /terms (meta.legal de la route), ouvertes sans compte. Rubriques et règles :
  lib/legalPages.js ; textes : rubrique `legal` des fichiers de langue. Une information que le serveur n'a pas (LEGAL_*
  du .env) s'affiche « à compléter », avec un avertissement en haut.
-->
<template>
  <div class="page-container section-y">
    <article class="max-w-3xl" :data-testid="`legal-${page}`">
      <h1 class="text-h2 text-ink">{{ t(`legal.${page}.title`) }}</h1>
      <p class="mt-4 text-lead text-ink-2">{{ t(`legal.${page}.lead`) }}</p>
      <p class="mt-2 text-sm text-ink-3">
        {{ t('legal.updated', { date: formatDateLong(LEGAL_DATE) }) }}
        <template v-if="locale !== 'fr'"> · {{ t('legal.french') }}</template>
      </p>
      <p v-if="session.loaded && isIncomplete(page, values)" role="status" class="mt-4 rounded-lg border border-line bg-wash p-3 text-sm text-ink-2" data-testid="legal-incomplete">
        {{ t('legal.incomplete') }}
      </p>

      <section v-for="section in LEGAL_SECTIONS[page]" :key="section" class="mt-8">
        <h2 class="text-h3 text-ink">{{ t(`legal.${page}.sections.${section}.title`) }}</h2>
        <dl v-if="section === 'publisher'" class="mt-3 space-y-2 text-ink-2">
          <div v-for="fact in facts" :key="fact.key" class="sm:flex sm:gap-4">
            <dt class="shrink-0 font-medium text-ink sm:w-56">{{ t(`legal.facts.${fact.key}`) }}</dt>
            <dd class="min-w-0 break-words">{{ fact.value }}</dd>
          </div>
        </dl>
        <template v-for="(block, i) in section === 'publisher' ? [] : blocks(section)" :key="i">
          <ul v-if="block.list" class="mt-3 list-disc space-y-1.5 pl-5 text-ink-2">
            <li v-for="line in block.lines" :key="line" class="break-words">{{ line }}</li>
          </ul>
          <p v-else class="mt-3 break-words text-ink-2">{{ block.lines[0] }}</p>
        </template>
      </section>

      <nav class="mt-10 border-t border-line pt-6" :aria-label="t('legal.others')">
        <ul class="flex flex-wrap gap-x-6 gap-y-2">
          <li v-for="other in others" :key="other">
            <router-link :to="LEGAL_PATHS[other]" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ t(`legal.${other}.title`) }}</router-link>
          </li>
        </ul>
      </nav>
    </article>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { session } from '../lib/auth.js'
import { formatDateLong } from '../lib/format.js'
import { LEGAL_DATE, LEGAL_PATHS, LEGAL_SECTIONS, isIncomplete, textBlocks } from '../lib/legalPages.js'

const props = defineProps({
  page: { type: String, required: true }, // 'legal', 'privacy' ou 'terms'
})

const { t, locale } = useI18n()

const values = computed(() => ({ ...session.legal, contact: session.contactEmail }))
const shown = (key) => values.value[key] || t('legal.missing')
const others = computed(() => Object.keys(LEGAL_PATHS).filter((key) => key !== props.page))

// Statut : facultatif (un particulier n'en a pas) ; directeur de la publication : l'éditeur, sauf précision
const facts = computed(() =>
  ['name', 'status', 'address', 'director', 'contact', 'host']
    .filter((key) => key !== 'status' || values.value.status)
    .map((key) => ({ key, value: key === 'director' ? values.value.director || shown('name') : shown(key) })),
)

const blocks = (section) =>
  textBlocks(t(`legal.${props.page}.sections.${section}.text`, { name: shown('name'), contact: shown('contact'), host: shown('host'), mediator: shown('mediator') }))
</script>
