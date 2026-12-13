<!--
  Paramètres d'accès au Google Sheet (page GoogleSheet).
  - Les champs sont préremplis avec les valeurs enregistrées pour le compte connecté (vides au départ).
  - Trois modes : 1. lien vers un Google Sheet (feuille partagée par lien), 2. sélection dans le Drive (compte
    Google), 3. fichier Excel de l'ordinateur (importé, puis gardé par le serveur). Le formulaire est toujours
    affiché, avec les trois modes.
  - Les onglets à synchroniser ne sont pas ici : section Onglet de la page (SyncTabs.vue).
  - Mode compte Google (compte connecté) : un seul bouton, « Choisir ma feuille ». Sans accès accordé, il passe d'abord
    par Google (accord, ?pick=1 dans l'adresse de retour), puis le sélecteur de Google s'ouvre tout seul au retour
    (lib/googlePicker.js) ; Overfolio n'a accès qu'à la feuille choisie.
  - Mode Excel : choisir un fichier .xlsx, puis Importer (POST /api/sheet-config/excel/) : le serveur le garde à la
    place du précédent et lit aussitôt ses onglets, comme Tout actualiser.
  - Événements : `loaded` et `saved` avec la configuration ({ source, mode, values, google, excel, … }) ;
    `synced` avec le résultat de la lecture des onglets après un import (même forme que Tout actualiser) ; `method` avec
    le mode choisi dans les cartes, même pas encore enregistré (suivi des étapes, ConnectionSteps.vue).
  - Feuille devenue illisible (fichier supprimé, accès qui ne la couvre plus) : le serveur l'oublie ; la page appelle
    `sheetNoLongerReadable(message)` (defineExpose) qui relit la configuration et dit pourquoi la rechoisir.
  - Deux cartes d'étape (StepCard.vue), comme le suivi des étapes sous le menu : 1. mode de connexion (avec l'état des
    paramètres en vigueur), 2. feuille choisie ou fichier importé. Prop `steps` : les étapes de connectionSteps().
-->
<template>
  <div class="space-y-6">
    <!-- Étape 1 : mode de connexion (1 lien public, 2 compte Google (Drive), 3 fichier Excel de l'ordinateur), avec
         l'état des paramètres en vigueur -->
    <StepCard :step="steps[0]" :number="1">
        <p class="text-sm text-ink-2" aria-live="polite">
          <template v-if="loading">{{ t('sheetSettings.loading') }}</template>
          <template v-else-if="loadError">{{ t('sheetSettings.unavailable') }}</template>
          <template v-else-if="config?.source === 'page'">
            {{ updatedLabel ? t('sheetSettings.savedAccountOn', { date: updatedLabel }) : t('sheetSettings.savedAccount') }}
          </template>
          <template v-else>{{ t('sheetSettings.accountEmpty') }}</template>
          <span v-if="!loading && !loadError && config" class="block font-medium text-ink" data-testid="sheet-mode">
            {{ t(`sheetSettings.mode.${config.mode}`, { name: sheetName }) }}
          </span>
          <span v-if="google.email" class="mt-1 block text-xs text-ink-3">{{ t('sheetSettings.scopeAccount', { email: google.email }) }}</span>
        </p>

        <div v-if="loadError" role="alert" class="mt-4 rounded-lg border border-danger-line bg-danger-wash p-4">
          <p class="text-ink">{{ loadError }}</p>
          <AppButton variant="secondary" size="sm" class="mt-3" @click="load">{{ t('chartUi.retry') }}</AppButton>
        </div>

      <fieldset v-show="config" class="mt-5">
        <legend class="sr-only">{{ t('sheetSettings.method.legend') }}</legend>
        <div class="grid gap-3 lg:grid-cols-3">
          <label
            v-for="option in METHODS"
            :key="option"
            class="flex cursor-pointer gap-3 rounded-lg border p-4 transition-colors"
            :class="method === option ? 'border-accent bg-accent-wash' : 'border-line-strong hover:bg-wash'"
          >
            <input v-model="method" type="radio" name="sheet-method" :value="option" class="mt-1 h-4 w-4 shrink-0 accent-accent" />
            <span>
              <span class="block font-semibold text-ink">{{ t(`sheetSettings.method.${option}.title`) }}</span>
              <span class="mt-1 block text-sm text-ink-2">{{ t(`sheetSettings.method.${option}.text`) }}</span>
            </span>
          </label>
        </div>
      </fieldset>
    </StepCard>

    <!-- Étape 2 : la feuille (lien, Drive) ou le fichier Excel du mode choisi -->
    <form v-show="config" id="sheet-settings-form" novalidate @submit.prevent="save">
    <StepCard :step="steps[1]" :number="2">
      <!-- Document (lien public) -->
      <fieldset v-if="method === 'public_link'">
        <legend class="sr-only">{{ t('sheetSettings.document') }}</legend>
        <div class="grid gap-5 md:grid-cols-2">
          <div v-for="field in DOC_FIELDS" :key="field.name" class="md:col-span-2">
            <label :for="`cfg-${field.name}`" class="block text-sm font-medium text-ink">{{ t(`sheetSettings.fields.${field.name}`) }}</label>
            <input
              :id="`cfg-${field.name}`"
              v-model="form[field.name]"
              type="text"
              autocomplete="off"
              spellcheck="false"
              :placeholder="field.placeholder"
              :aria-invalid="!!errors[field.name]"
              :aria-describedby="`cfg-${field.name}-help`"
              :class="inputClass(field.name)"
            />
            <p :id="`cfg-${field.name}-help`" class="mt-1.5 text-sm" :class="errors[field.name] ? 'text-danger' : 'text-ink-3'">
              {{ errors[field.name] || t(`sheetSettings.help.${field.name}`) }}
            </p>
          </div>
        </div>
      </fieldset>

      <!-- Compte Google (mode 2) : connexion, accord d'accès, puis choix de la feuille dans le sélecteur de Google -->
      <section v-if="method === 'google'" aria-labelledby="sheet-google-title" data-testid="sheet-google">
        <h3 id="sheet-google-title" class="font-semibold text-ink">{{ t('sheetSettings.google.title') }}</h3>
        <p class="mt-2 max-w-2xl text-sm text-ink-2">{{ t('sheetSettings.google.text') }}</p>

        <!-- Serveur sans réglages Google (clé API, numéro de projet, clé de chiffrement) -->
        <p v-if="!google.available" class="mt-4 text-sm text-ink-3" data-testid="sheet-google-unavailable">
          {{ t('sheetSettings.google.unavailable') }}
        </p>
        <!-- Pas connecté -->
        <div v-else-if="!google.signed_in" class="mt-4">
          <AppButton variant="secondary" :to="{ path: '/newpage', query: { next: '/googlesheet?mode=google' } }" data-testid="sheet-google-sign-in">
            {{ t('sheetSettings.google.signInFirst') }}
          </AppButton>
        </div>
        <!-- Connecté, accès pas encore accordé : même bouton, l'accord chez Google d'abord, puis le sélecteur au retour -->
        <div v-else-if="!google.authorized" class="mt-4">
          <AppButton data-testid="sheet-google-authorize" @click="authorizeGoogle">{{ t('sheetSettings.google.choose') }}</AppButton>
          <p class="mt-2 max-w-2xl text-xs text-ink-3">{{ t('sheetSettings.google.authorizeHelp', { email: google.email }) }}</p>
        </div>
        <!-- Accès accordé : choisir (ou changer) la feuille -->
        <div v-else class="mt-4 space-y-3">
          <p v-if="config?.mode === 'google'" class="text-sm text-ink" data-testid="sheet-google-chosen">
            {{ t('sheetSettings.google.chosen', { name: sheetName }) }}
          </p>
          <div class="flex flex-wrap items-center gap-3">
            <AppButton :disabled="picking || saving" :aria-busy="picking" data-testid="sheet-google-choose" @click="chooseSheet">
              {{ picking ? t('sheetSettings.google.picking') : config?.mode === 'google' ? t('sheetSettings.google.change') : t('sheetSettings.google.choose') }}
            </AppButton>
            <AppButton variant="ghost" :disabled="picking || saving" data-testid="sheet-google-revoke" @click="revokeGoogle">
              {{ t('sheetSettings.google.revoke') }}
            </AppButton>
          </div>
          <p class="text-xs text-ink-3">{{ t('sheetSettings.google.authorizedAs', { email: google.email }) }}</p>
        </div>
        <p v-if="sheetLost" class="mt-3 text-sm font-medium text-danger" role="alert" data-testid="sheet-google-lost">{{ sheetLost }}</p>
        <p v-if="googleNotice" class="mt-3 text-sm font-medium text-success" role="status">{{ googleNotice }}</p>
      </section>

      <!-- Fichier Excel (mode 3) : choisir le fichier sur l'ordinateur, puis l'importer -->
      <section v-if="method === 'excel'" aria-labelledby="sheet-excel-title" data-testid="sheet-excel">
        <h3 id="sheet-excel-title" class="font-semibold text-ink">{{ t('sheetSettings.excel.title') }}</h3>
        <p class="mt-2 max-w-2xl text-sm text-ink-2">{{ t('sheetSettings.excel.text') }}</p>
        <p v-if="config?.mode === 'excel' && config.excel" class="mt-4 text-sm text-ink" data-testid="sheet-excel-current">
          {{ t('sheetSettings.excel.current', { name: config.excel.name, date: formatDateTime(config.excel.uploaded_at) }) }}
        </p>
        <div class="mt-4 flex flex-wrap items-end gap-3">
          <div class="min-w-0 flex-1 basis-64">
            <p id="cfg-excel-label" class="block text-sm font-medium text-ink">{{ t('sheetSettings.excel.file') }}</p>
            <!-- Bouton du site plutôt que celui du navigateur : ses mots suivent la langue du site -->
            <div class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-2">
              <input
                id="cfg-excel-file"
                ref="excelInput"
                type="file"
                :accept="EXCEL_ACCEPT"
                :disabled="importing"
                aria-labelledby="cfg-excel-label cfg-excel-choose"
                aria-describedby="cfg-excel-name cfg-excel-help"
                class="peer sr-only"
                data-testid="sheet-excel-file"
                @change="chooseExcel"
              />
              <label
                id="cfg-excel-choose"
                for="cfg-excel-file"
                class="inline-flex h-11 cursor-pointer items-center rounded-lg border border-line-strong bg-paper px-4 text-[0.9375rem] font-semibold text-ink transition-colors hover:bg-wash peer-focus-visible:ring-2 peer-focus-visible:ring-accent-ring peer-disabled:cursor-not-allowed peer-disabled:opacity-60"
              >
                {{ t('sheetSettings.excel.choose') }}
              </label>
              <span id="cfg-excel-name" class="min-w-0 truncate text-sm text-ink-2" data-testid="sheet-excel-name">
                {{ excelFile ? excelFile.name : t('sheetSettings.excel.noFile') }}
              </span>
            </div>
            <p id="cfg-excel-help" class="mt-1.5 text-sm text-ink-3">{{ t('sheetSettings.excel.help', { max: EXCEL_MAX_MB }) }}</p>
          </div>
          <AppButton :disabled="!excelFile || importing" :aria-busy="importing" data-testid="sheet-excel-import" @click="importExcel">
            {{ importing ? t('sheetSettings.excel.importing') : config?.mode === 'excel' ? t('sheetSettings.excel.reimport') : t('sheetSettings.excel.import') }}
          </AppButton>
          <!-- Effacer : retire aussi le fichier gardé par le serveur -->
          <AppButton v-if="config?.mode === 'excel'" variant="ghost" :disabled="importing || saving" @click="clearConfig">
            {{ t('sheetSettings.clearAccount') }}
          </AppButton>
        </div>
        <p v-if="excelNotice" class="mt-3 text-sm font-medium text-success" role="status">{{ excelNotice }}</p>
      </section>

      <div v-if="saveError" role="alert" class="mt-6 flex flex-col gap-4 rounded-lg border border-danger-line bg-danger-wash p-4 sm:flex-row sm:items-start">
        <div class="min-w-0 flex-1">
          <p class="font-semibold text-danger">{{ t('sheetSettings.saveFailed') }}</p>
          <p class="mt-1 text-ink">{{ saveError }}</p>
        </div>
        <!-- Case des fichiers Drive décochée chez Google : la capture du Tutorial montre où cocher (agrandie au clic) -->
        <a
          v-if="driveDenied"
          href="/tutorial/google-drive-access.png"
          target="_blank"
          rel="noopener"
          class="block shrink-0 sm:w-72"
          data-testid="drive-denied-image"
        >
          <img
            src="/tutorial/google-drive-access.png"
            :alt="t('sheetTutorial.steps.connect.driveCheckboxAlt')"
            width="1027"
            height="667"
            class="h-auto w-full rounded-md border border-line"
          />
        </a>
      </div>

      <div v-if="method === 'public_link'" class="mt-6 flex flex-wrap items-center gap-3">
        <AppButton type="submit" :disabled="saving" :aria-busy="saving">
          {{ saving ? t('sheetSettings.saving') : t('sheetSettings.save') }}
        </AppButton>
        <AppButton variant="ghost" :disabled="saving || !dirty" @click="fill(config)">{{ t('sheetSettings.cancel') }}</AppButton>
        <AppButton
          v-if="config?.source === 'page'"
          variant="secondary"
          class="sm:ml-auto"
          :disabled="saving"
          @click="clearConfig"
        >
          {{ t('sheetSettings.clearAccount') }}
        </AppButton>
        <span v-if="notice" class="text-sm font-medium text-success" role="status">{{ notice }}</span>
      </div>
    </StepCard>
    </form>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import AppButton from './ui/AppButton.vue'
import StepCard from './StepCard.vue'
import { useRoute, useRouter } from 'vue-router'
import {
  EXCEL_MAX_BYTES,
  apiMessage,
  getPickerToken,
  getSheetConfig,
  googleDriveStartUrl,
  resetSheetConfig,
  revokeGoogleDrive,
  saveSheetConfig,
  uploadExcel,
} from '../lib/api.js'
import { formatDateTime } from '../lib/format.js'
import { pickSpreadsheet } from '../lib/googlePicker.js'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()

defineProps({
  steps: { type: Array, required: true }, // étapes de connectionSteps() : en-têtes des cartes 1 et 2
})
const emit = defineEmits(['loaded', 'saved', 'synced', 'method'])

// Noms et aides des champs : rubrique sheetSettings.fields / sheetSettings.help de i18n/*.json
const DOC_FIELDS = [
  {
    name: 'sheet_id',
    placeholder: 'https://docs.google.com/spreadsheets/d/…/edit',
  },
]
// Les onglets à synchroniser se règlent dans la section Onglet de la page (SyncTabs.vue) : ce formulaire ne les envoie pas,
// le serveur garde la liste enregistrée

// Modes de connexion (cartes à choix unique en haut du formulaire)
const METHODS = ['public_link', 'google', 'excel']
const method = ref('public_link')
// Mode choisi, même pas encore enregistré : suivi des étapes de la page (ConnectionSteps.vue)
watch(method, (value) => emit('method', value), { immediate: true })

const FIELD_NAMES = DOC_FIELDS.map((field) => field.name)

const config = ref(null)
const loading = ref(true)
const loadError = ref('')

const form = reactive(Object.fromEntries(FIELD_NAMES.map((name) => [name, ''])))
const errors = ref({})
const saving = ref(false)
const saveError = ref('')
const notice = ref('')

const updatedLabel = computed(() => (config.value?.updated_at ? formatDateTime(config.value.updated_at) : ''))

const google = computed(() => config.value?.google ?? { available: false, signed_in: false, authorized: false, email: '' })
const sheetName = computed(() => config.value?.values?.doc_name || config.value?.values?.sheet_id || '')
function savedMethod(next) {
  if (next?.mode === 'excel' || next?.method === 'excel') return 'excel'
  return next?.mode === 'google' || next?.method === 'google' ? 'google' : 'public_link'
}

const dirty = computed(
  () =>
    !!config.value &&
    (method.value !== savedMethod(config.value) ||
      FIELD_NAMES.some((name) => form[name] !== (config.value.values[name] ?? ''))),
)

function inputClass(name) {
  return [
    'mt-1.5 h-11 w-full rounded-lg border bg-paper px-3.5 text-[0.9375rem] text-ink placeholder:text-ink-3',
    errors.value[name] ? 'border-danger' : 'border-line-strong',
  ]
}

function fill(next) {
  if (!next) return
  method.value = savedMethod(next)
  for (const name of FIELD_NAMES) form[name] = next.values[name] ?? ''
  errors.value = {}
  saveError.value = ''
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    config.value = await getSheetConfig()
    fill(config.value)
    applyGoogleReturn()
    emit('loaded', config.value)
  } catch (err) {
    loadError.value = err.message
  } finally {
    loading.value = false
  }
}

onMounted(load)

let noticeTimer = 0
onBeforeUnmount(() => clearTimeout(noticeTimer))

function showNotice(text) {
  notice.value = text
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, 6000)
}

async function save() {
  if (saving.value) return
  saving.value = true
  errors.value = {}
  saveError.value = ''
  notice.value = ''
  try {
    config.value = await saveSheetConfig({ ...form })
    fill(config.value)
    showNotice(t('sheetSettings.savedNotice'))
    emit('saved', config.value)
  } catch (err) {
    errors.value = err.fields || {}
    saveError.value = Object.keys(errors.value).length ? t('sheetSettings.fixFields') : err.message
  } finally {
    saving.value = false
  }
}

async function clearConfig() {
  if (!window.confirm(t('sheetSettings.confirmClearAccount'))) return
  saving.value = true
  saveError.value = ''
  try {
    config.value = await resetSheetConfig()
    fill(config.value)
    showNotice(t('sheetSettings.accountCleared'))
    emit('saved', config.value)
  } catch (err) {
    saveError.value = err.message
  } finally {
    saving.value = false
  }
}

// ---------- Mode compte Google ----------
const picking = ref(false)
// Retour de Google sans l'accès aux fichiers Drive (google_drive_denied) : l'encadré d'erreur montre la case à cocher
const driveDenied = computed(() => Boolean(saveError.value) && saveError.value === apiMessage('google_drive_denied'))
const googleNotice = ref('')
// Feuille oubliée par le serveur (plus lisible : google_sheet_not_found, ou accès retiré) : dit pourquoi il faut la rechoisir
const sheetLost = ref('')

/** Appelée par la page quand une lecture (onglets, Tout actualiser) a trouvé la feuille illisible : relit la configuration. */
async function sheetNoLongerReadable(message) {
  await load()
  sheetLost.value = message
  googleNotice.value = ''
}
defineExpose({ sheetNoLongerReadable })

// Retour de Google (?google=connected ou ?google_error=<code>) ou lien vers le mode compte Google (?mode=google).
// Accord donné depuis « Choisir ma feuille » (?pick=1) : le sélecteur s'ouvre tout seul.
function applyGoogleReturn() {
  const { google: done, google_error: failure, mode, pick, ...rest } = route.query
  if (!done && !failure && mode !== 'google') return
  method.value = 'google'
  if (done === 'connected') googleNotice.value = t('sheetSettings.google.connected')
  if (typeof failure === 'string') saveError.value = apiMessage(failure, {}, t('login.error'))
  router.replace({ query: rest }) // un rechargement ne réaffiche pas le message, ni ne rouvre le sélecteur
  if (done === 'connected' && pick === '1' && google.value.authorized) chooseSheet()
}

function authorizeGoogle() {
  window.location.assign(googleDriveStartUrl('/googlesheet?mode=google&pick=1'))
}

async function chooseSheet() {
  picking.value = true
  saveError.value = ''
  googleNotice.value = ''
  sheetLost.value = ''
  try {
    const token = await getPickerToken()
    const doc = await pickSpreadsheet({
      accessToken: token.access_token,
      apiKey: token.api_key,
      appId: token.app_id,
      locale: locale.value,
    })
    if (!doc) return // sélecteur fermé sans choix
    saving.value = true
    config.value = await saveSheetConfig({ method: 'google', sheet_id: doc.id, doc_name: doc.name })
    fill(config.value)
    googleNotice.value = t('sheetSettings.google.saved', { name: doc.name || doc.id })
    emit('saved', config.value)
  } catch (err) {
    saveError.value =
      err.message === 'picker_unavailable' ? t('sheetSettings.google.pickerFailed') : Object.values(err.fields || {})[0] || err.message
    // Accès retiré entre-temps : la page repropose de l'autoriser
    if (['google_access_revoked', 'google_not_authorized'].includes(err.code)) await load()
    if (err.code === 'google_access_revoked') sheetLost.value = saveError.value
  } finally {
    picking.value = false
    saving.value = false
  }
}

// ---------- Mode fichier Excel ----------
// .xlsx et .xlsm : classeurs Excel (aussi enregistrés par LibreOffice ou Numbers au format Excel)
const EXCEL_ACCEPT = '.xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const EXCEL_MAX_MB = EXCEL_MAX_BYTES / (1024 * 1024)
const excelInput = ref(null)
const excelFile = ref(null)
const importing = ref(false)
const excelNotice = ref('')

function chooseExcel(event) {
  const file = event.target.files?.[0] ?? null
  excelNotice.value = ''
  saveError.value = ''
  // Trop gros : refusé tout de suite, sans l'envoyer (le serveur le refuserait aussi)
  if (file && file.size > EXCEL_MAX_BYTES) {
    saveError.value = apiMessage('excel_too_big', { max: EXCEL_MAX_MB })
    event.target.value = ''
    excelFile.value = null
    return
  }
  excelFile.value = file
}

async function importExcel() {
  if (!excelFile.value || importing.value) return
  importing.value = true
  saveError.value = ''
  excelNotice.value = ''
  try {
    const result = await uploadExcel(excelFile.value)
    config.value = result.config
    fill(config.value)
    excelNotice.value = t('sheetSettings.excel.imported', { name: result.config.excel?.name ?? excelFile.value.name })
    excelFile.value = null
    if (excelInput.value) excelInput.value.value = ''
    emit('saved', config.value)
    emit('synced', result.sync)
  } catch (err) {
    saveError.value = err.message
  } finally {
    importing.value = false
  }
}

async function revokeGoogle() {
  if (!window.confirm(t('sheetSettings.google.confirmRevoke'))) return
  saving.value = true
  saveError.value = ''
  try {
    await revokeGoogleDrive()
    await load()
    method.value = 'google'
    googleNotice.value = t('sheetSettings.google.revoked')
  } catch (err) {
    saveError.value = err.message
  } finally {
    saving.value = false
  }
}

</script>
