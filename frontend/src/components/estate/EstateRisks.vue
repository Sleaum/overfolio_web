<!--
  Models > Estate, « Risques » (views/ModelsEstatePage.vue, après le calendrier de donations) : un voyant par risque
  (estateRisks de lib/estateRisks.js) : liquidité, indivision, concentration, cryptos, démarches (faite ou non, date de
  la dernière revue, gardées sur ton compte : estate.checks) et risque législatif (les règles en discussion, avec ce
  qu'elles changeraient à tes droits, et une case pour calculer toute la page avec elles : estate.proposed).
  Props : `lines` (assetLines, devise d'affichage), `params` (estateParams, en euros), `result` (succession(params)),
  `share` (0 à 1), `toDisplay` et `toEur` (conversions).
-->
<template>
  <section aria-labelledby="titre-risques" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="estate-risks">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-risques" class="text-h3 text-ink">{{ t('estatePage.risks.title') }}</h2>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.risks.lead') }}</p>
    </div>
    <p v-if="!risks.length" class="px-4 py-4 text-sm text-ink-2 sm:px-6">{{ t('estatePage.risks.none') }}</p>
    <ul v-else class="grid gap-4 p-4 sm:p-6 lg:grid-cols-2">
      <li v-for="risk in risks" :key="risk.key" class="rounded-lg border border-line p-4" :class="risk.key === 'steps' || risk.key === 'law' ? 'lg:col-span-2' : ''" :data-testid="`estate-risk-${risk.key}`">
        <div class="flex items-center gap-2">
          <span class="h-2.5 w-2.5 shrink-0 rounded-full" :class="DOT[risk.level]" aria-hidden="true"></span>
          <h3 class="font-semibold text-ink">{{ t(`estatePage.risks.${risk.key}.title`) }}</h3>
          <span class="ml-auto text-xs font-medium" :class="TEXT[risk.level]" :data-testid="`estate-risk-level-${risk.key}`">{{ t(`estatePage.risks.levels.${risk.level}`) }}</span>
        </div>
        <p v-if="risk.key !== 'steps' && risk.key !== 'law'" class="mt-2 text-sm text-ink-2">{{ sentence(risk) }}</p>

        <!-- Démarches -->
        <ul v-if="risk.key === 'steps'" class="mt-3 divide-y divide-line">
          <li v-for="step in risk.values.steps" :key="step.key" class="flex flex-wrap items-center gap-x-5 gap-y-2 py-2.5">
            <span class="h-2 w-2 shrink-0 rounded-full" :class="DOT[step.level]" aria-hidden="true"></span>
            <span class="min-w-[14rem] flex-1 text-sm text-ink">
              {{ t(`estatePage.risks.steps.items.${step.key}.name`) }}
              <span class="block text-xs text-ink-3">{{ t(`estatePage.risks.steps.items.${step.key}.hint`) }}</span>
            </span>
            <template v-if="step.key === 'lastSurvivor'">
              <span class="text-sm text-ink-2">{{ t(`estatePage.risks.steps.lastSurvivor.${step.state}`) }}</span>
            </template>
            <template v-else>
              <label class="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
                <input type="checkbox" class="h-4 w-4 accent-accent" :checked="Boolean(checkOf(step.key).done)" :data-testid="`estate-check-${step.key}`" @change="setCheck(step.key, { done: $event.target.checked || null })" />
                {{ t('estatePage.risks.steps.done') }}
              </label>
              <label class="inline-flex items-center gap-2 text-sm text-ink-2">
                {{ t('estatePage.risks.steps.reviewed') }}
                <input type="date" :max="today" :value="checkOf(step.key).reviewed ?? ''" :class="INPUT" @change="setCheck(step.key, { reviewed: $event.target.value || null })" />
              </label>
              <span v-if="step.state === 'stale'" class="text-xs font-medium text-warning">{{ t('estatePage.risks.steps.stale', { years: REVIEW_YEARS }) }}</span>
            </template>
          </li>
        </ul>
        <p v-if="risk.key === 'steps'" class="mt-2 text-xs text-ink-3">{{ t('estatePage.risks.steps.note') }}</p>

        <!-- Risque législatif -->
        <template v-if="risk.key === 'law'">
          <p v-if="!risk.values.rules.length" class="mt-2 text-sm text-ink-2">{{ t('estatePage.risks.law.none') }}</p>
          <template v-else>
            <p class="mt-2 text-sm text-ink-2">{{ t('estatePage.risks.law.lead') }}</p>
            <ul class="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
              <li v-for="item in risk.values.rules" :key="`${item.id}-${item.key}`">{{ ruleText(item) }}</li>
            </ul>
            <p v-if="withProposed" class="mt-3 text-sm text-ink" data-testid="estate-law-effect">
              {{
                Math.abs(withProposed.tax - withoutProposed.tax) < 0.5
                  ? t('estatePage.risks.law.noEffect', { now: formatAmount(toDisplay(withoutProposed.tax)) })
                  : t('estatePage.risks.law.effect', { now: formatAmount(toDisplay(withoutProposed.tax)), then: formatAmount(toDisplay(withProposed.tax)) })
              }}
            </p>
            <label class="mt-3 inline-flex cursor-pointer items-start gap-2 text-sm text-ink">
              <input type="checkbox" class="mt-0.5 h-4 w-4 accent-accent" :checked="Boolean(settings.proposed)" data-testid="estate-proposed" @change="updateEstate({ proposed: $event.target.checked || null })" />
              <span>
                {{ t('estatePage.risks.law.toggle') }}
                <span class="mt-0.5 block text-xs text-ink-3">{{ t('estatePage.risks.law.toggleHint') }}</span>
              </span>
            </label>
          </template>
        </template>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { succession } from '../../lib/estate.js'
import { REVIEW_YEARS, estateRisks } from '../../lib/estateRisks.js'
import { ruleOf } from '../../lib/estateRules.js'
import { estateSettings, updateEstate } from '../../lib/estateSettings.js'
import { formatAmount, percent } from '../../lib/format.js'

const props = defineProps({
  lines: { type: Array, required: true },
  params: { type: Object, required: true },
  result: { type: Object, default: null },
  share: { type: Number, default: 1 },
  toDisplay: { type: Function, required: true },
  toEur: { type: Function, required: true },
})

const { t } = useI18n()

const INPUT = 'rounded-lg border border-line-strong bg-paper px-2 py-1 text-sm tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const DOT = { ok: 'bg-success', watch: 'bg-warning', alert: 'bg-danger' }
const TEXT = { ok: 'text-success', watch: 'text-warning', alert: 'text-danger' }
const today = new Date().toISOString().slice(0, 10)

const settings = computed(() => estateSettings.value)
const risks = computed(() =>
  estateRisks({
    lines: props.lines.map((line) => ({ ...line, value: props.toEur(line.value) ?? 0 })),
    share: props.share,
    result: props.result,
    settings: settings.value,
    today,
  }),
)

/** Phrase d'un risque, avec ses montants dans la devise d'affichage. */
function sentence(risk) {
  const v = risk.values
  let key = `estatePage.risks.${risk.key}.${risk.level}`
  if (risk.key === 'liquidity' && v.tax <= 0) key = 'estatePage.risks.liquidity.noTax'
  if (risk.key === 'indivision' && risk.level === 'ok') key = v.realEstate <= 0 ? 'estatePage.risks.indivision.none' : 'estatePage.risks.indivision.ok'
  if (risk.key === 'crypto' && v.crypto <= 0) key = 'estatePage.risks.crypto.none'
  if (risk.key === 'liquidity') return t(key, { liquid: formatAmount(props.toDisplay(v.liquid)), tax: formatAmount(props.toDisplay(v.tax)) })
  if (risk.key === 'indivision') return t(key, { realEstate: formatAmount(props.toDisplay(v.realEstate)), count: v.count, share: percent(v.share) })
  if (risk.key === 'concentration') return t(key, { name: v.name, share: percent(v.share) })
  if (risk.key === 'crypto') return t(key, { crypto: formatAmount(props.toDisplay(v.crypto)) })
  return ''
}

/* ---------- Démarches ---------- */

const checkOf = (key) => settings.value.checks?.[key] ?? {}
function setCheck(key, patch) {
  const all = { ...(settings.value.checks ?? {}) }
  const merged = { ...(all[key] ?? {}), ...patch }
  for (const name of Object.keys(merged)) if (merged[name] === null || merged[name] === undefined) delete merged[name]
  // Cocher « fait » sans date : la date du jour, pour savoir quand la revoir
  if (patch.done && !merged.reviewed) merged.reviewed = today
  if (Object.keys(merged).length) all[key] = merged
  else delete all[key]
  updateEstate({ checks: Object.keys(all).length ? all : null })
}

/* ---------- Risque législatif ---------- */

// Montant clé de chaque règle en discussion, et le même dans la règle en vigueur
const AMOUNT = { insuranceAllowance: (value) => value.allowance, familyCash: (value) => value.amount }
function ruleText(item) {
  const pick = AMOUNT[item.key]
  const current = ruleOf(item.id, { date: today })
  return t(`estatePage.risks.law.rules.${item.key}`, {
    amount: formatAmount(props.toDisplay(pick(item.value))),
    current: current ? formatAmount(props.toDisplay(pick(current.value))) : '–',
  })
}

// Tes droits d'aujourd'hui avec et sans les règles en discussion
const withoutProposed = computed(() => succession({ ...props.params, proposed: false }))
const withProposed = computed(() => {
  const result = succession({ ...props.params, proposed: true })
  return result.heirs && withoutProposed.value.heirs ? result : null
})
</script>
