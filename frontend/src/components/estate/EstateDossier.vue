<!--
  Models > Estate, « Dossier de transmission » (views/ModelsEstatePage.vue, en dernier) : ce que tes proches doivent
  trouver le jour venu. Tu notes tes interlocuteurs (notaire, banques, assureurs…), où sont tes documents et où sont
  les instructions d'accès à tes cryptos, gardés sur ton compte (estate.contacts, documents, cryptoWhere). Jamais de
  clé, de phrase de récupération ni de mot de passe : un texte qui y ressemble n'est pas enregistré (looksSecret, et le
  serveur le refuse aussi). Dessous, l'aperçu de la feuille (EstateDossierSheet.vue), mise à jour avec ta feuille ;
  « Imprimer ou enregistrer en PDF » imprime cette feuille seule, en clair (copie dans <body>, styles d'impression
  ci-dessous). Props : `lines`, `result`, `toDisplay` (comme EstateDossierSheet).
-->
<template>
  <section aria-labelledby="titre-dossier" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="estate-dossier">
    <div class="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-4 sm:px-6">
      <div class="max-w-3xl">
        <h2 id="titre-dossier" class="text-h3 text-ink">{{ t('estatePage.dossier.title') }}</h2>
        <p class="mt-1 text-sm text-ink-3">{{ t('estatePage.dossier.lead') }}</p>
      </div>
      <AppButton variant="secondary" size="sm" data-testid="estate-print" @click="printDossier">{{ t('estatePage.dossier.print') }}</AppButton>
    </div>

    <p class="mx-4 mt-4 rounded-lg bg-wash p-4 text-sm font-medium text-warning sm:mx-6">{{ t('estatePage.dossier.noSecrets') }}</p>

    <!-- Tes interlocuteurs -->
    <fieldset class="p-4 sm:p-6" data-testid="estate-contacts">
      <legend class="sr-only">{{ t('estatePage.dossier.contacts') }}</legend>
      <p class="text-sm font-semibold text-ink" aria-hidden="true">{{ t('estatePage.dossier.contacts') }}</p>
      <ul v-if="contacts.length" class="mt-3 space-y-3">
        <li v-for="(contact, index) in contacts" :key="index" class="flex flex-wrap items-end gap-3">
          <div>
            <label :for="`estate-role-${index}`" class="block text-xs text-ink-2">{{ t('estatePage.dossier.role') }}</label>
            <AppSelect :id="`estate-role-${index}`" class="mt-1" size="sm" :model-value="contact.role ?? 'other'" @update:model-value="(value) => setContact(index, { role: value })">
              <option v-for="role in ROLES" :key="role" :value="role">{{ t(`estatePage.dossier.roles.${role}`) }}</option>
            </AppSelect>
          </div>
          <div class="min-w-[12rem] flex-1">
            <label :for="`estate-nom-${index}`" class="block text-xs text-ink-2">{{ t('estatePage.dossier.name') }}</label>
            <input :id="`estate-nom-${index}`" type="text" maxlength="100" :value="contact.name ?? ''" :class="[INPUT, 'mt-1 w-full']" @change="setContact(index, { name: $event.target.value.trim() || null }, $event)" />
          </div>
          <div class="min-w-[14rem] flex-1">
            <label :for="`estate-contact-${index}`" class="block text-xs text-ink-2">{{ t('estatePage.dossier.contact') }}</label>
            <input :id="`estate-contact-${index}`" type="text" maxlength="200" :value="contact.contact ?? ''" :class="[INPUT, 'mt-1 w-full']" @change="setContact(index, { contact: $event.target.value.trim() || null }, $event)" />
          </div>
          <AppButton variant="secondary" size="sm" :aria-label="t('estatePage.dossier.removeContact', { n: index + 1 })" @click="removeContact(index)">{{ t('estatePage.family.remove') }}</AppButton>
        </li>
      </ul>
      <AppButton class="mt-3" variant="secondary" size="sm" :disabled="contacts.length >= MAX_CONTACTS" data-testid="estate-add-contact" @click="addContact">{{ t('estatePage.dossier.addContact') }}</AppButton>
    </fieldset>

    <!-- Documents et cryptos -->
    <div class="grid gap-4 border-t border-line p-4 sm:p-6 md:grid-cols-2">
      <div>
        <label for="estate-documents" class="block text-sm font-semibold text-ink">{{ t('estatePage.dossier.documents') }}</label>
        <p class="mt-0.5 text-xs text-ink-3">{{ t('estatePage.dossier.documentsHint') }}</p>
        <textarea id="estate-documents" rows="4" maxlength="2000" :value="settings.documents ?? ''" :class="[INPUT, 'mt-2 w-full']" @change="setNote('documents', $event)"></textarea>
      </div>
      <div>
        <label for="estate-cryptos" class="block text-sm font-semibold text-ink">{{ t('estatePage.dossier.crypto') }}</label>
        <p class="mt-0.5 text-xs text-ink-3">{{ t('estatePage.dossier.cryptoHint') }}</p>
        <textarea id="estate-cryptos" rows="4" maxlength="500" :value="settings.cryptoWhere ?? ''" :class="[INPUT, 'mt-2 w-full']" data-testid="estate-crypto-where" @change="setNote('cryptoWhere', $event)"></textarea>
      </div>
    </div>
    <p v-if="refused" role="alert" class="px-4 pb-4 text-sm font-medium text-danger sm:px-6" data-testid="estate-secret-refused">{{ t('estatePage.dossier.refused') }}</p>

    <!-- Aperçu de la feuille -->
    <div class="border-t border-line p-4 sm:p-6">
      <p class="text-sm font-medium text-ink-2">{{ t('estatePage.dossier.preview') }}</p>
      <div class="mt-3 rounded-lg border border-line p-4 sm:p-6">
        <EstateDossierSheet :lines="lines" :result="result" :to-display="toDisplay" />
      </div>
    </div>

    <!-- La feuille seule, pour l'impression -->
    <Teleport to="body">
      <div v-if="printing" class="estate-print">
        <EstateDossierSheet :lines="lines" :result="result" :to-display="toDisplay" />
      </div>
    </Teleport>
  </section>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppButton from '../ui/AppButton.vue'
import AppSelect from '../ui/AppSelect.vue'
import EstateDossierSheet from './EstateDossierSheet.vue'
import { estateSettings, looksSecret, updateEstate } from '../../lib/estateSettings.js'

defineProps({
  lines: { type: Array, required: true },
  result: { type: Object, default: null },
  toDisplay: { type: Function, required: true },
})

const { t } = useI18n()

const INPUT = 'rounded-lg border border-line-strong bg-paper px-3 py-2 text-sm text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const ROLES = ['notary', 'bank', 'insurer', 'advisor', 'accountant', 'other']
const MAX_CONTACTS = 20

const settings = computed(() => estateSettings.value)
const contacts = computed(() => settings.value.contacts ?? [])
const refused = ref(false)

/** Un texte qui ressemble à un secret n'est pas enregistré : le champ revient à sa valeur gardée. */
function refuse(event, kept) {
  refused.value = true
  if (event?.target) event.target.value = kept ?? ''
}

function setContact(index, patch, event) {
  const [field] = Object.keys(patch)
  if (patch[field] && looksSecret(patch[field])) return refuse(event, contacts.value[index]?.[field])
  refused.value = false
  const next = contacts.value.map((contact, i) => {
    if (i !== index) return contact
    const merged = { ...contact, ...patch }
    for (const key of Object.keys(merged)) if (merged[key] === null || merged[key] === undefined) delete merged[key]
    return merged
  })
  updateEstate({ contacts: next })
}
const addContact = () => updateEstate({ contacts: [...contacts.value, { role: 'notary' }] })
function removeContact(index) {
  const next = contacts.value.filter((_, i) => i !== index)
  updateEstate({ contacts: next.length ? next : null })
}

function setNote(key, event) {
  const text = event.target.value.trim()
  if (text && looksSecret(text)) return refuse(event, settings.value[key])
  refused.value = false
  updateEstate({ [key]: text || null })
}

/* ---------- Impression ---------- */

// La feuille seule, en clair : copie dans <body> le temps de l'impression, mode sombre retiré puis remis
const printing = ref(false)
async function printDossier() {
  const html = document.documentElement
  const dark = html.classList.contains('dark')
  printing.value = true
  document.body.classList.add('printing-dossier')
  html.classList.remove('dark')
  const done = () => {
    window.removeEventListener('afterprint', done)
    document.body.classList.remove('printing-dossier')
    if (dark) html.classList.add('dark')
    printing.value = false
  }
  window.addEventListener('afterprint', done)
  await nextTick()
  window.print()
}
</script>

<style>
/* Dossier de transmission : seule la feuille s'imprime (copie dans <body>, components/estate/EstateDossier.vue) */
.estate-print {
  display: none;
}
@media print {
  body.printing-dossier > *:not(.estate-print) {
    display: none !important;
  }
  body.printing-dossier > .estate-print {
    display: block;
  }
}
</style>
