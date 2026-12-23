<!--
  Suivi des étapes de la page GoogleSheet › Connection (sous le menu de gauche, envoyé là par views/SourcePage.vue) : barre de progression
  « Étape n sur 4 », puis les quatre étapes reliées par un trait (lib/connectionSteps.js) : rond vert coché quand
  l'étape est faite (avec son résultat), rond bleu pour l'étape en cours, gris pour celles d'après. Chaque étape mène à
  son bloc de la page. En bas : la prochaine étape, ou « tes données sont en base ». Un chargement d'un jour d'avant
  n'est plus à jour : l'actualisation redevient l'étape en cours (« Pas à jour : chargé le … »).
  Ouvert sur grand écran, sauf si tu l'as replié (préférence sheetSteps) ; replié sur petit écran (menu en onglets).
-->
<template>
  <nav :aria-label="t('connectionSteps.label')" class="lg:px-3">
    <!-- Même allure que les autres blocs sous un menu (couleurs des actifs, « Financier ou usage ») : sans cadre, se replie
         en cliquant sur son titre ; replié, il dit encore où tu en es -->
    <details :open="open" data-testid="connection-steps" @toggle="onToggle">
      <summary class="cursor-pointer select-none text-xs font-semibold uppercase tracking-wide text-ink-3 hover:text-ink">
        {{ t('connectionSteps.kicker') }}
        <span v-if="!open" class="mt-1 block text-sm normal-case tracking-normal" :class="allDone ? 'text-success' : 'text-accent'" data-testid="connection-steps-state">{{ state }}</span>
      </summary>
      <p class="mt-3 text-xl font-bold text-ink" aria-live="polite">
        {{ state }}
      </p>
      <div
        class="mt-3 h-2 overflow-hidden rounded-full bg-line"
        role="progressbar"
        :aria-valuemin="0"
        :aria-valuemax="model.steps.length"
        :aria-valuenow="model.done"
        :aria-label="t('connectionSteps.doneLabel')"
      >
        <div class="h-full rounded-full transition-[width] duration-300" :class="allDone ? 'bg-success' : 'bg-accent'" :style="{ width: `${(model.done / model.steps.length) * 100}%` }"></div>
      </div>

      <ol class="mt-5">
        <li v-for="(step, i) in model.steps" :key="step.key" class="flex gap-3.5" :aria-current="step.status === 'current' ? 'step' : undefined">
          <div class="flex w-8 shrink-0 flex-col items-center">
            <span
              aria-hidden="true"
              class="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold"
              :class="{
                'bg-success text-on-accent': step.status === 'done',
                'border-2 border-accent bg-accent-wash text-accent': step.status === 'current',
                'border-2 border-line-strong bg-paper text-ink-3': step.status === 'todo',
              }"
            >
              <svg v-if="step.status === 'done'" viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <path d="M5 12l5 5L20 7" />
              </svg>
              <template v-else>{{ i + 1 }}</template>
            </span>
            <span v-if="i < model.steps.length - 1" aria-hidden="true" class="my-1 min-h-[1.5rem] w-0.5 flex-1" :class="step.status === 'done' ? 'bg-success' : 'bg-line'"></span>
          </div>
          <a :href="`#${step.anchor}`" class="-ml-2 -mt-1 mb-1 block min-w-0 flex-1 rounded-lg px-2 pb-4 pt-1 hover:bg-accent-wash focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring" @click.prevent="goTo(step.anchor)">
            <span class="block font-semibold" :class="step.status === 'todo' ? 'text-ink-3' : 'text-ink'">{{ title(step) }}</span>
            <!-- Long nom sans espace (identifiant d'une feuille) : coupé n'importe où, jamais hors de la carte -->
            <span class="mt-0.5 block text-sm leading-snug [overflow-wrap:anywhere]" :class="{ 'text-success': step.status === 'done', 'text-accent': step.status === 'current', 'text-ink-3': step.status === 'todo' }">
              <span class="sr-only">{{ t(`connectionSteps.status.${step.status}`) }} : </span>{{ summary(step) }}
            </span>
          </a>
        </li>
      </ol>

      <p class="border-t border-line pt-4 text-sm text-ink-2">
        <span v-if="allDone" class="font-semibold text-success">{{ t('connectionSteps.ready') }}</span>
        <template v-else>
          {{ t('connectionSteps.next') }}
          <a :href="`#${next.anchor}`" class="font-semibold text-accent hover:text-accent-hover hover:underline" @click.prevent="goTo(next.anchor)">{{ title(next) }}</a>
        </template>
      </p>
    </details>
  </nav>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { stepTitleKey } from '../lib/connectionSteps.js'
import { formatDateTime } from '../lib/format.js'
import { readPreference, writePreference } from '../lib/preferences.js'

const props = defineProps({
  model: { type: Object, required: true }, // connectionSteps() de lib/connectionSteps.js
})

const { t } = useI18n()

const allDone = computed(() => props.model.done === props.model.steps.length)
const state = computed(() =>
  allDone.value ? t('connectionSteps.allDone') : t('connectionSteps.progress', { step: props.model.done + 1, total: props.model.steps.length }),
)

// Ouvert sur grand écran (menu en colonne) sauf s'il a été replié ; replié sur petit écran (menu en onglets)
const wide = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(min-width: 1024px)').matches)
const open = ref(wide && readPreference('sheetSteps') !== 'closed')
function onToggle(event) {
  open.value = event.target.open
  if (wide) writePreference('sheetSteps', open.value ? null : 'closed')
}

const next = computed(() => props.model.steps.find((step) => step.status !== 'done') ?? props.model.steps[0])

/** Titre : l'étape 2 s'appelle « Fichier importé » en mode Excel (lib/connectionSteps.js). */
const title = (step) => t(stepTitleKey(step))

/** Résumé : le résultat d'une étape faite, ce qu'il reste à faire sinon. */
function summary(step) {
  const { info } = step
  const excel = info.method === 'excel'
  if (step.status !== 'done') {
    // Raison précise (accès retiré, fichier manquant, chargement d'un jour d'avant…) : elle remplace le texte habituel,
    // même pour une étape à venir
    if (info.reason) {
      const text = t(`connectionSteps.reasons.${info.reason}`, { date: info.date ? formatDateTime(info.date) : '' })
      return step.status === 'current' && info.reason !== 'stale' ? t('connectionSteps.inProgress', { text }) : text
    }
    const todo = step.key === 'file' && excel ? t('connectionSteps.steps.fileExcel.todo') : t(`connectionSteps.steps.${step.key}.todo`)
    return step.status === 'current' ? t('connectionSteps.inProgress', { text: todo }) : todo
  }
  if (step.key === 'mode') return t(`connectionSteps.methods.${info.method}`)
  if (step.key === 'file') return t(excel ? 'connectionSteps.steps.fileExcel.done' : 'connectionSteps.steps.file.done', { name: info.name })
  if (step.key === 'tabs') return t('connectionSteps.steps.tabs.done', { count: info.count }, info.count)
  return t('connectionSteps.steps.refresh.done', { date: info.date ? formatDateTime(info.date) : '', count: info.count }, info.count)
}

/** Va au bloc de l'étape et y met le focus (lecteurs d'écran, clavier). */
function goTo(anchor) {
  const target = document.getElementById(anchor)
  if (!target) return
  target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
  target.focus({ preventScroll: true })
}
</script>
