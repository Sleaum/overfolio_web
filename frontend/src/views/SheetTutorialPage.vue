<!--
  Page « Tutorial » de la rubrique GoogleSheet (/googlesheet/tutorial) : comment créer et remplir la feuille, puis la
  brancher. Cinq étapes : copier la feuille modèle (bouton « Copier le modèle », lien SHEET_TEMPLATE_URL du serveur
  reçu par /api/auth/me/, ouvert sur le compte Google connecté à Overfolio ; sans modèle, créer une feuille vierge), remplir les onglets (un bloc par onglet : à quoi il sert, colonnes
  indispensables et facultatives, exemple de lignes, explication des colonnes), règles d'écriture, brancher la feuille
  (lien vers Connection, avec la capture de l'écran de Google où cocher l'accès aux fichiers Drive), chaque mois. Onglets, colonnes et exemples : lib/sheetTutorial.js. Aucun appel à l'API.
-->
<template>
  <div>
    <header class="max-w-3xl">
      <h1 class="text-h2 text-ink">{{ t('pages.sheetTutorial') }}</h1>
      <p class="mt-3 text-lead text-ink-2">{{ t('sheetTutorial.lead') }}</p>
    </header>

    <!-- Sommaire -->
    <nav class="mt-8 max-w-3xl rounded-lg border border-line bg-wash p-5" :aria-label="t('sheetTutorial.summary')">
      <p class="font-semibold text-ink">{{ t('sheetTutorial.summary') }}</p>
      <ol class="mt-2 list-decimal space-y-1 pl-5 text-ink-2">
        <li v-for="step in STEPS" :key="step">
          <a :href="`#${step}`" class="hover:text-ink hover:underline">{{ stepTitle(step) }}</a>
        </li>
      </ol>
    </nav>

    <!-- 1. Copier la feuille modèle (SHEET_TEMPLATE_URL du serveur) ; sans modèle, créer une feuille vierge -->
    <section :id="STEPS[0]" class="mt-12 max-w-3xl scroll-mt-24">
      <h2 class="text-h3 text-ink">1. {{ stepTitle('create') }}</h2>
      <template v-if="copyUrl">
        <ol class="mt-4 list-decimal space-y-2 pl-5 text-ink-2">
          <li v-for="(line, index) in tList('sheetTutorial.steps.create.copyItems', { email: accountEmail })" :key="index">{{ line }}</li>
        </ol>
        <AppButton class="mt-6" :href="copyUrl" target="_blank" rel="noopener noreferrer" data-testid="tutorial-copy-template">
          {{ t('sheetTutorial.steps.create.copyButton') }}
        </AppButton>
        <p class="mt-2 text-sm text-ink-3">{{ t('sheetTutorial.steps.create.copyNote') }}</p>
      </template>
      <template v-else>
        <p class="mt-4 rounded-lg border border-line bg-wash p-4 text-sm text-ink-2" data-testid="tutorial-no-template">
          {{ t('sheetTutorial.steps.create.blankNote') }}
        </p>
        <ol class="mt-4 list-decimal space-y-2 pl-5 text-ink-2">
          <li v-for="(line, index) in tList('sheetTutorial.steps.create.items')" :key="index">{{ line }}</li>
        </ol>
      </template>
      <ul class="mt-4 flex flex-wrap gap-2">
        <li v-for="tab in TUTORIAL_TABS" :key="tab.name">
          <a :href="`#tab-${tab.name}`" class="inline-flex items-center gap-2 rounded-md border border-line bg-paper px-2.5 py-1 font-mono text-sm text-ink hover:bg-wash">
            {{ tab.name }}
            <span class="font-sans text-xs text-ink-3">{{ tab.required ? t('sheetTutorial.required') : t('sheetTutorial.optionalTab') }}</span>
          </a>
        </li>
      </ul>
    </section>

    <!-- 2. Remplir les onglets -->
    <section :id="STEPS[1]" class="mt-12 scroll-mt-24">
      <h2 class="max-w-3xl text-h3 text-ink">2. {{ t('sheetTutorial.steps.tabs.title') }}</h2>
      <p class="mt-3 max-w-3xl text-ink-2">{{ copyUrl ? t('sheetTutorial.steps.tabs.introTemplate') : t('sheetTutorial.steps.tabs.intro') }}</p>

      <article
        v-for="tab in TUTORIAL_TABS"
        :id="`tab-${tab.name}`"
        :key="tab.name"
        class="mt-8 scroll-mt-24 rounded-xl border border-line bg-paper p-5 shadow-soft sm:p-6"
        :data-testid="`tutorial-tab-${tab.name}`"
      >
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 class="font-mono text-lg font-semibold text-ink">{{ tab.name }}</h3>
          <span class="text-sm text-ink-3">{{ tab.required ? t('sheetTutorial.required') : t('sheetTutorial.optionalTab') }}</span>
        </div>
        <p class="mt-2 max-w-3xl text-ink-2">{{ t(`sheetTutorial.tabs.${tab.name}`) }}</p>
        <p class="mt-2 text-sm text-ink-2">
          <span class="font-medium text-ink">{{ t('sheetTutorial.usedBy') }}</span>
          {{ tab.pages.map((page) => MENU_NAMES[page]).join(', ') }}
        </p>

        <dl class="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt class="font-medium text-ink">{{ t('sheetTutorial.essential') }}</dt>
            <dd class="mt-1.5 flex flex-wrap gap-1.5">
              <code v-for="key in tab.essential" :key="key" class="rounded border border-accent bg-accent-wash px-1.5 py-0.5 text-xs text-ink">{{ COLUMNS[key].name }}</code>
            </dd>
          </div>
          <div v-if="tab.optional.length">
            <dt class="font-medium text-ink">{{ t('sheetTutorial.optional') }}</dt>
            <dd class="mt-1.5 flex flex-wrap gap-1.5">
              <code v-for="key in tab.optional" :key="key" class="rounded border border-line bg-wash px-1.5 py-0.5 text-xs text-ink-2">{{ COLUMNS[key].name }}</code>
            </dd>
          </div>
        </dl>

        <!-- Exemple : ce que montre la feuille, ligne 1 = en-tête -->
        <p class="mt-5 text-sm font-medium text-ink">{{ t('sheetTutorial.example') }}</p>
        <div class="mt-2 overflow-x-auto rounded-lg border border-line">
          <table class="min-w-full text-sm">
            <thead class="bg-wash">
              <tr>
                <th v-for="key in tab.example.columns" :key="key" scope="col" class="whitespace-nowrap px-3 py-2 text-left font-semibold text-ink">
                  {{ COLUMNS[key].name }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, index) in tab.example.rows" :key="index" class="border-t border-line">
                <td
                  v-for="(value, column) in row"
                  :key="column"
                  class="whitespace-nowrap px-3 py-2 text-ink-2"
                  :class="{ 'text-right tabular-nums': COLUMNS[tab.example.columns[column]].type === 'number' }"
                >
                  {{ cell(tab.example.columns[column], value) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Explication des colonnes (celles de history sont celles de portfolio) -->
        <p v-if="tab.sameAs" class="mt-4 text-sm text-ink-2">{{ t('sheetTutorial.sameAs', { tab: tab.sameAs }) }}</p>
        <dl v-else class="mt-5 space-y-2 text-sm">
          <div v-for="key in explainedColumns(tab)" :key="key" class="sm:flex sm:gap-3">
            <dt class="shrink-0 sm:w-56"><code class="text-ink">{{ COLUMNS[key].name }}</code></dt>
            <dd class="text-ink-2">{{ t(`sheetTutorial.columns.${key}`) }}</dd>
          </div>
        </dl>
      </article>
    </section>

    <!-- 3. Règles d'écriture -->
    <section :id="STEPS[2]" class="mt-12 max-w-3xl scroll-mt-24">
      <h2 class="text-h3 text-ink">3. {{ t('sheetTutorial.steps.rules.title') }}</h2>
      <ul class="mt-4 list-disc space-y-2 pl-5 text-ink-2">
        <li v-for="(line, index) in tList('sheetTutorial.steps.rules.items')" :key="index">{{ line }}</li>
      </ul>
    </section>

    <!-- 4. Brancher la feuille -->
    <section :id="STEPS[3]" class="mt-12 max-w-3xl scroll-mt-24">
      <h2 class="text-h3 text-ink">4. {{ t('sheetTutorial.steps.connect.title') }}</h2>
      <ol class="mt-4 list-decimal space-y-2 pl-5 text-ink-2">
        <li v-for="(line, index) in tList('sheetTutorial.steps.connect.items')" :key="index">{{ line }}</li>
      </ol>
      <!-- Écran de Google (mode 2) : la case des fichiers Drive est à cocher, sinon l'accès est refusé (google_drive_denied).
           Capture sans adresse réelle : public/tutorial/google-drive-access.png -->
      <figure class="mt-6" data-testid="tutorial-drive-checkbox">
        <p class="text-ink-2">{{ t('sheetTutorial.steps.connect.driveCheckbox') }}</p>
        <img
          src="/tutorial/google-drive-access.png"
          :alt="t('sheetTutorial.steps.connect.driveCheckboxAlt')"
          width="1027"
          height="667"
          loading="lazy"
          class="mt-3 h-auto w-full rounded-lg border border-line"
        />
        <figcaption class="mt-2 text-sm text-ink-3">{{ t('sheetTutorial.steps.connect.driveCheckboxCaption') }}</figcaption>
      </figure>
      <AppButton class="mt-6" :to="SHEET_PATH" data-testid="tutorial-open-connection">
        {{ t('sheetTutorial.openConnection', { menu: MENU_NAMES.connection }) }}
      </AppButton>
    </section>

    <!-- 5. Chaque mois -->
    <section :id="STEPS[4]" class="mt-12 max-w-3xl scroll-mt-24">
      <h2 class="text-h3 text-ink">5. {{ t('sheetTutorial.steps.monthly.title') }}</h2>
      <ul class="mt-4 list-disc space-y-2 pl-5 text-ink-2">
        <li v-for="(line, index) in tList('sheetTutorial.steps.monthly.items')" :key="index">{{ line }}</li>
      </ul>
    </section>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../components/ui/AppButton.vue'
import { tList } from '../i18n/index.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { formatDateNumeric, formatNumber } from '../lib/format.js'
import { session } from '../lib/auth.js'
import { COLUMNS, TUTORIAL_TABS, explainedColumns, templateCopyUrl } from '../lib/sheetTutorial.js'

const { t } = useI18n()

const SHEET_PATH = '/googlesheet'
const STEPS = ['create', 'tabs', 'rules', 'connect', 'monthly']

// Feuille modèle à copier (onglets, colonnes, exemples et listes déroulantes déjà en place), si le serveur en propose une
const copyUrl = computed(() => templateCopyUrl(session.sheetTemplate, session.user?.email ?? ''))
const accountEmail = computed(() => session.user?.email ?? '')

/** Titre d'une étape ; la première dépend du modèle : le copier, ou créer une feuille vierge. */
const stepTitle = (step) =>
  step === 'create' && copyUrl.value ? t('sheetTutorial.steps.create.copyTitle') : t(`sheetTutorial.steps.${step}.title`)

/** Cellule d'exemple, écrite comme dans la feuille (date et nombres dans la langue active ; données fictives). */
function cell(key, value) {
  if (value === '' || value === null || value === undefined) return ''
  if (COLUMNS[key].type === 'date') return formatDateNumeric(value)
  if (COLUMNS[key].type === 'number') return formatNumber(value)
  return value
}
</script>
