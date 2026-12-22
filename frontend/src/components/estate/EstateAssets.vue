<!--
  Models > Estate, « Par actif » (views/ModelsEstatePage.vue, après ta succession) : chaque ligne de portfolio et son
  régime de transmission (lib/estateAssets.js : dans la succession, résidence principale, assurance vie, pacte Dutreil,
  pas à toi), déduit de son enveloppe et de son type et modifiable (profil estate.assetRegimes) ; le graphique empilé
  par groupe et par type d'actif (lib/charts/estate.js, masquable : models-estate-assets) ; les droits qu'entraîne
  chaque ligne (lineTaxes) ; tes contrats d'assurance vie (primes après 70 ans, bénéficiaires : estate.insurance) ;
  ce que demande un pacte Dutreil. Props : `lines` (assetLines, devise d'affichage), `result` (succession), `share`
  (0 à 1), `toDisplay` et `toEur` (conversions), `birthYear` (celle de FIRE).
-->
<template>
  <section aria-labelledby="titre-par-actif" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="estate-assets">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-par-actif" class="text-h3 text-ink">{{ t('estatePage.assets.title') }}</h2>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.assets.lead') }}</p>
    </div>

    <p v-if="!lines.length" class="px-4 py-4 text-sm text-ink-2 sm:px-6">{{ t('estatePage.assets.empty') }}</p>
    <template v-else>
      <div v-if="groups.length && isChartVisible('models-estate-assets')" class="p-4 sm:p-6" data-testid="estate-assets-chart">
        <BaseChart :option="chartOption" :height="80 + groups.length * 56" :label="chartSummary" />
      </div>

      <div class="overflow-x-auto border-t border-line">
        <table class="w-full min-w-[44rem] border-collapse text-sm" data-testid="estate-assets-table">
          <caption class="sr-only">{{ t('estatePage.assets.caption') }}</caption>
          <thead>
            <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
              <th scope="col" class="px-4 py-3 sm:px-6">{{ t('estatePage.assets.line') }}</th>
              <th scope="col" class="px-3 py-3">{{ t('estatePage.assets.asset') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.assets.value') }}</th>
              <th scope="col" class="px-3 py-3">{{ t('estatePage.assets.regime') }}</th>
              <th scope="col" class="px-4 py-3 text-right sm:px-6">{{ t('estatePage.assets.tax') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="line in lines" :key="line.key" class="border-b border-line last:border-b-0">
              <th scope="row" class="px-4 py-2 text-left font-medium text-ink sm:px-6">
                {{ line.name }}
                <span v-if="line.envelope" class="block text-xs font-normal text-ink-3">{{ line.envelope }}</span>
              </th>
              <td class="px-3 py-2 text-ink-2">{{ line.asset }}</td>
              <td class="px-3 py-2 text-right tabular-nums text-ink">{{ formatAmount(line.value) }}</td>
              <td class="px-3 py-2">
                <AppSelect
                  size="sm"
                  display="block"
                  class="w-60"
                  :model-value="line.regime"
                  :aria-label="t('estatePage.assets.regimeOf', { name: line.name })"
                  @update:model-value="(value) => setRegime(line, value)"
                >
                  <option v-for="regime in REGIMES" :key="regime" :value="regime">
                    {{ regime === line.auto ? t('estatePage.assets.byDefault', { regime: t(`estatePage.regimes.${regime}`) }) : t(`estatePage.regimes.${regime}`) }}
                  </option>
                </AppSelect>
              </td>
              <td class="px-4 py-2 text-right tabular-nums text-ink sm:px-6">{{ line.regime === 'notMine' ? '–' : formatAmount(toDisplay(taxes.get(line.key) ?? 0)) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="border-t border-line px-4 py-3 text-xs text-ink-3 sm:px-6">{{ t('estatePage.assets.taxHint', { share: percent(share) }) }}</p>

      <!-- Tes contrats d'assurance vie -->
      <div v-if="contracts.length" class="border-t border-line p-4 sm:p-6" data-testid="estate-contracts">
        <p class="text-sm font-semibold text-ink">{{ t('estatePage.insurance.title') }}</p>
        <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.insurance.lead', insuranceRules) }}</p>
        <ul class="mt-4 space-y-4">
          <li v-for="(contract, index) in contracts" :key="contract.key" class="grid gap-3 rounded-lg bg-wash p-4 md:grid-cols-[minmax(0,1fr)_12rem_16rem] md:items-end">
            <div>
              <p class="font-medium text-ink">{{ contract.key }}</p>
              <p class="text-sm tabular-nums text-ink-2">{{ formatAmount(contract.value) }}</p>
            </div>
            <div>
              <label :for="`estate-apres70-${index}`" class="block text-xs text-ink-2">{{ t('estatePage.insurance.after70') }}</label>
              <input
                :id="`estate-apres70-${index}`"
                type="number"
                min="0"
                step="1000"
                :value="settingsOf(contract.key).after70 ?? ''"
                placeholder="0"
                :class="[INPUT, 'mt-1 w-full']"
                @change="setContract(contract.key, { after70: parseAmount($event.target.value) })"
              />
            </div>
            <div v-if="settingsOf(contract.key).after70 > 0" class="md:order-last md:col-span-2 md:col-start-2">
              <label :for="`estate-valeur70-${index}`" class="block text-xs text-ink-2">{{ t('estatePage.insurance.after70Value') }}</label>
              <input
                :id="`estate-valeur70-${index}`"
                type="number"
                min="0"
                step="1000"
                :value="settingsOf(contract.key).after70Value ?? ''"
                :placeholder="String(settingsOf(contract.key).after70)"
                :class="[INPUT, 'mt-1 w-full md:max-w-48']"
                @change="setContract(contract.key, { after70Value: parseAmount($event.target.value) })"
              />
              <p class="mt-1 text-xs text-ink-3">{{ t('estatePage.insurance.after70ValueHint') }}</p>
            </div>
            <div>
              <label :for="`estate-beneficiaires-${index}`" class="block text-xs text-ink-2">{{ t('estatePage.insurance.beneficiaries') }}</label>
              <AppSelect
                :id="`estate-beneficiaires-${index}`"
                class="mt-1"
                display="block"
                size="sm"
                :model-value="settingsOf(contract.key).beneficiaries ?? 'children'"
                @update:model-value="(value) => setContract(contract.key, { beneficiaries: value === 'children' ? null : value })"
              >
                <option v-for="choice in BENEFICIARIES" :key="choice" :value="choice">{{ t(`estatePage.insurance.choices.${choice}`) }}</option>
              </AppSelect>
            </div>
          </li>
        </ul>
        <p class="mt-3 text-xs text-ink-3">{{ ageHint }}</p>
      </div>

      <!-- Pacte Dutreil -->
      <div v-if="lines.some((line) => line.regime === 'dutreil')" class="border-t border-line p-4 sm:p-6" data-testid="estate-dutreil">
        <p class="text-sm font-semibold text-ink">{{ t('estatePage.dutreil.title') }}</p>
        <p class="mt-1 max-w-3xl text-sm text-ink-2">{{ t('estatePage.dutreil.text', dutreilRules) }}</p>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppSelect from '../ui/AppSelect.vue'
import BaseChart from '../charts/BaseChart.vue'
import { useTheme } from '../../composables/useTheme.js'
import { GROUPS, REGIMES, REGIME_GROUP, lineTaxes } from '../../lib/estateAssets.js'
import { rule } from '../../lib/estateRules.js'
import { estateSettings, updateEstate } from '../../lib/estateSettings.js'
import { estateAssetsOption } from '../../lib/charts/estate.js'
import { formatAmount, percent, percentPrecise } from '../../lib/format.js'
import { isChartVisible } from '../../lib/hiddenCharts.js'
import { chartInk } from '../../lib/palette.js'

const props = defineProps({
  lines: { type: Array, required: true },
  result: { type: Object, default: null },
  share: { type: Number, default: 1 },
  toDisplay: { type: Function, required: true },
  toEur: { type: Function, required: true },
  birthYear: { type: Number, default: null },
})

const { t } = useI18n()
const theme = useTheme()

const INPUT = 'rounded-lg border border-line-strong bg-paper px-3 py-1.5 text-sm tabular-nums text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent'
const BENEFICIARIES = ['children', 'spouse', 'half']
const today = new Date().toISOString().slice(0, 10)
// Règles du jour, ou celles en discussion si tu as choisi de simuler avec (Risques)
const rules = computed(() => ({ date: today, proposed: Boolean(estateSettings.value.proposed) }))

/* ---------- Régimes ---------- */

function setRegime(line, value) {
  const next = { ...(estateSettings.value.assetRegimes ?? {}) }
  if (value === line.auto) delete next[line.key]
  else next[line.key] = value
  updateEstate({ assetRegimes: Object.keys(next).length ? next : null })
}

// Droits qu'entraîne chaque ligne (en euros)
const taxes = computed(() => {
  const linesEur = props.lines.map((line) => ({ ...line, value: props.toEur(line.value) ?? 0, gross: props.toEur(line.gross) ?? 0 }))
  return lineTaxes(linesEur, { share: props.share }, props.result)
})

/* ---------- Graphique ---------- */

// Par groupe, par type d'actif : ta part de ce qui est dans la succession ou à part, l'assurance vie en entier
const groups = computed(() =>
  GROUPS.map((key) => {
    const byAsset = new Map()
    for (const line of props.lines) {
      if (REGIME_GROUP[line.regime] !== key) continue
      const value = line.regime === 'lifeInsurance' ? line.value : line.value * props.share
      byAsset.set(line.asset || '–', (byAsset.get(line.asset || '–') ?? 0) + value)
    }
    const items = [...byAsset].filter(([, value]) => value > 0).map(([asset, value]) => ({ asset, value }))
    return { key, label: t(`estatePage.groups.${key}`), items }
  }).filter((group) => group.items.length),
)
const ink = computed(() => chartInk(theme.isDark.value ? 'dark' : 'light'))
const chartOption = computed(() => estateAssetsOption(groups.value, ink.value))
const chartSummary = computed(() =>
  groups.value.map((group) => t('estatePage.assets.chartSummaryItem', { group: group.label, amount: formatAmount(group.items.reduce((sum, item) => sum + item.value, 0)) })).join(', '),
)

/* ---------- Assurance vie ---------- */

// Contrats : les enveloppes des lignes en assurance vie (montants de la devise d'affichage)
const contracts = computed(() => {
  const byName = new Map()
  for (const line of props.lines) {
    if (line.regime !== 'lifeInsurance') continue
    const key = line.envelope || line.key
    byName.set(key, (byName.get(key) ?? 0) + line.value)
  }
  return [...byName].map(([key, value]) => ({ key, value }))
})
const settingsOf = (key) => estateSettings.value.insurance?.[key] ?? {}

/** Champ vide -> null ; sinon un montant en euros, positif. */
function parseAmount(raw) {
  const text = String(raw).trim()
  const value = Number(text.replace(',', '.'))
  if (text === '' || !Number.isFinite(value)) return null
  return Math.min(1e10, Math.max(0, Math.round(value)))
}
function setContract(key, patch) {
  const all = { ...(estateSettings.value.insurance ?? {}) }
  const merged = { ...(all[key] ?? {}), ...patch }
  for (const name of Object.keys(merged)) if (merged[name] === null || merged[name] === undefined) delete merged[name]
  if (Object.keys(merged).length) all[key] = merged
  else delete all[key]
  updateEstate({ insurance: Object.keys(all).length ? all : null })
}

const insuranceRules = computed(() => {
  const before = rule('fr.insurance.before70', rules.value)
  return {
    allowance: formatAmount(props.toDisplay(before.allowance)),
    rate: percent(before.brackets[0][1]),
    top: percentPrecise(before.brackets[1][1]),
    threshold: formatAmount(props.toDisplay(before.brackets[0][0])),
    after70: formatAmount(props.toDisplay(rule('fr.insurance.after70.allowance', rules.value))),
  }
})
const ageHint = computed(() => {
  if (props.birthYear === null) return t('estatePage.insurance.ageUnknown')
  const age = Number(today.slice(0, 4)) - props.birthYear
  return age < 70 ? t('estatePage.insurance.ageBefore', { age, year: props.birthYear + 70 }) : t('estatePage.insurance.ageAfter', { age })
})

/* ---------- Dutreil ---------- */

const dutreilRules = computed(() => {
  const commitment = rule('fr.dutreil.commitment', rules.value)
  return { share: percent(rule('fr.dutreil.exemption', rules.value)), collective: commitment.collective, individual: commitment.individual }
})
</script>
