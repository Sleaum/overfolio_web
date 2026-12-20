<!--
  Models > Estate : la feuille du dossier de transmission, en lecture seule (components/estate/EstateDossier.vue
  l'affiche en aperçu et l'imprime seule). Ta famille, ce que tu possèdes par enveloppe (envelopeGroups de
  lib/estateAssets.js), tes contrats d'assurance vie, l'estimation des droits, tes démarches, tes interlocuteurs, où
  sont tes documents et les instructions d'accès à tes cryptos. Jamais de clé, de phrase de récupération ni de mot de
  passe : le profil les refuse (looksSecret). Props : `lines` (assetLines, devise d'affichage), `result` (succession),
  `toDisplay` (euros -> devise d'affichage).
-->
<template>
  <article class="space-y-6 text-sm text-ink" data-testid="estate-dossier-sheet">
    <header>
      <h3 class="text-h3 text-ink">{{ t('estatePage.dossier.sheet.title') }}</h3>
      <p class="mt-1 text-ink-2">{{ t('estatePage.dossier.sheet.made', { date: formatDateLong(today) }) }}</p>
    </header>

    <!-- Ta famille -->
    <section>
      <h4 class="font-semibold text-ink">{{ t('estatePage.family.title') }}</h4>
      <p class="mt-1 text-ink-2">{{ familyText }}</p>
    </section>

    <!-- Ce que tu possèdes -->
    <section>
      <h4 class="font-semibold text-ink">{{ t('estatePage.dossier.sheet.assets') }}</h4>
      <table class="mt-2 w-full border-collapse">
        <thead>
          <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
            <th scope="col" class="py-2 pr-3">{{ t('estatePage.dossier.sheet.envelope') }}</th>
            <th scope="col" class="py-2 pr-3">{{ t('estatePage.assets.regime') }}</th>
            <th scope="col" class="py-2 text-right">{{ t('estatePage.assets.value') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="group in groups" :key="group.envelope" class="border-b border-line">
            <th scope="row" class="py-1.5 pr-3 text-left font-medium">
              {{ group.envelope || t('estatePage.dossier.sheet.noEnvelope') }}
              <span class="font-normal text-ink-3">· {{ t('estatePage.dossier.sheet.lines', { count: group.count }, group.count) }}</span>
            </th>
            <td class="py-1.5 pr-3 text-ink-2">{{ group.regimes.map((regime) => t(`estatePage.regimes.${regime}`)).join(', ') }}</td>
            <td class="py-1.5 text-right tabular-nums">{{ formatAmount(group.value) }}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- Assurance vie -->
    <section v-if="contracts.length">
      <h4 class="font-semibold text-ink">{{ t('estatePage.insurance.title') }}</h4>
      <ul class="mt-1 space-y-0.5 text-ink-2">
        <li v-for="contract in contracts" :key="contract.key">
          {{ t('estatePage.dossier.sheet.contract', { name: contract.key, value: formatAmount(contract.value), beneficiaries: t(`estatePage.insurance.choices.${contract.beneficiaries}`) }) }}
        </li>
      </ul>
    </section>

    <!-- Estimation -->
    <section v-if="result && result.heirs">
      <h4 class="font-semibold text-ink">{{ t('estatePage.dossier.sheet.estimate') }}</h4>
      <p class="mt-1 text-ink-2">
        {{ t('estatePage.dossier.sheet.estimateText', { transmitted: formatAmount(toDisplay(result.transmitted)), tax: formatAmount(toDisplay(result.tax)), net: formatAmount(toDisplay(result.net)) }) }}
      </p>
    </section>

    <!-- Démarches -->
    <section>
      <h4 class="font-semibold text-ink">{{ t('estatePage.risks.steps.title') }}</h4>
      <ul class="mt-1 space-y-0.5 text-ink-2">
        <li v-for="key in CHECKS" :key="key">{{ stepText(key) }}</li>
      </ul>
    </section>

    <!-- Interlocuteurs -->
    <section>
      <h4 class="font-semibold text-ink">{{ t('estatePage.dossier.contacts') }}</h4>
      <p v-if="!contacts.length" class="mt-1 text-ink-3">{{ t('estatePage.dossier.sheet.empty') }}</p>
      <ul v-else class="mt-1 space-y-0.5 text-ink-2">
        <li v-for="(contact, index) in contacts" :key="index">
          <span class="font-medium text-ink">{{ t(`estatePage.dossier.roles.${contact.role ?? 'other'}`) }}</span>
          <template v-if="contact.name"> · {{ contact.name }}</template>
          <template v-if="contact.contact"> · {{ contact.contact }}</template>
        </li>
      </ul>
    </section>

    <!-- Documents et cryptos -->
    <section>
      <h4 class="font-semibold text-ink">{{ t('estatePage.dossier.documents') }}</h4>
      <p class="mt-1 whitespace-pre-line text-ink-2">{{ settings.documents || t('estatePage.dossier.sheet.empty') }}</p>
    </section>
    <section>
      <h4 class="font-semibold text-ink">{{ t('estatePage.dossier.crypto') }}</h4>
      <p class="mt-1 whitespace-pre-line text-ink-2">{{ settings.cryptoWhere || t('estatePage.dossier.sheet.empty') }}</p>
    </section>

    <p class="border-t border-line pt-3 text-xs text-ink-3">{{ t('estatePage.dossier.sheet.footer', { date: formatDateLong(RULES_CHECKED) }) }}</p>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { envelopeGroups } from '../../lib/estateAssets.js'
import { RULES_CHECKED } from '../../lib/estateRules.js'
import { CHECKS } from '../../lib/estateRisks.js'
import { estateSettings } from '../../lib/estateSettings.js'
import { formatAmount, formatDateLong } from '../../lib/format.js'

const props = defineProps({
  lines: { type: Array, required: true },
  result: { type: Object, default: null },
  toDisplay: { type: Function, required: true },
})

const { t } = useI18n()
const today = new Date().toISOString().slice(0, 10)

const settings = computed(() => estateSettings.value)
const groups = computed(() => envelopeGroups(props.lines.filter((line) => line.regime !== 'notMine')))
const contacts = computed(() => settings.value.contacts ?? [])

// Contrats d'assurance vie : leurs enveloppes, avec les bénéficiaires choisis (enfants par défaut)
const contracts = computed(() =>
  groups.value
    .filter((group) => group.regimes.includes('lifeInsurance'))
    .map((group) => ({ key: group.envelope, value: group.value, beneficiaries: settings.value.insurance?.[group.envelope]?.beneficiaries ?? 'children' })),
)

const familyText = computed(() => {
  const s = settings.value
  const status = t(`estatePage.status.${s.status ?? 'single'}`)
  const children = (s.children ?? []).map((child, index) => (child.birthYear ? `${t('estatePage.family.child', { n: index + 1 })} (${child.birthYear})` : t('estatePage.family.child', { n: index + 1 })))
  return t('estatePage.dossier.sheet.family', { status, children: children.length ? children.join(', ') : t('estatePage.family.noChildren') })
})

function stepText(key) {
  const check = settings.value.checks?.[key]
  const name = t(`estatePage.risks.steps.items.${key}.name`)
  if (!check?.done) return t('estatePage.dossier.sheet.stepMissing', { name })
  return check.reviewed ? t('estatePage.dossier.sheet.stepDone', { name, date: formatDateLong(check.reviewed) }) : t('estatePage.dossier.sheet.stepDoneNoDate', { name })
}
</script>
