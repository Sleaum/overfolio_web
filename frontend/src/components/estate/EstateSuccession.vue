<!--
  Models > Estate, « Ta succession aujourd'hui » (views/ModelsEstatePage.vue) : qui reçoit quoi et combien de droits,
  d'après ta famille et le régime de chaque ligne (succession de lib/estate.js : succession et assurance vie), puis le
  graphique des droits selon le nombre d'enfants (taxByChildren, lib/charts/estate.js ; masquable :
  models-estate-children). Props : `params` (estateParams, en euros), `result` (succession(params)), `toDisplay`
  (euros -> devise d'affichage), `wealth` (devise d'affichage), `share` (%).
-->
<template>
  <section aria-labelledby="titre-succession" class="mt-10 rounded-xl border border-line bg-paper shadow-soft" data-testid="estate-succession">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-succession" class="text-h3 text-ink">{{ t('estatePage.succession.title') }}</h2>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ lead }}</p>
    </div>

    <p v-if="result.reason" class="px-4 py-4 text-sm text-ink-2 sm:px-6" data-testid="estate-reason">{{ t(`estatePage.reasons.${result.reason}`) }}</p>
    <template v-else>
      <!-- Chiffres clés -->
      <dl class="grid gap-4 p-4 sm:grid-cols-3 sm:p-6">
        <div class="rounded-lg bg-wash p-4">
          <dt class="text-sm text-ink-2">{{ t('estatePage.succession.estate') }}</dt>
          <dd class="mt-1 text-2xl font-semibold tabular-nums text-ink">{{ formatAmount(toDisplay(result.transmitted)) }}</dd>
          <dd v-if="result.insurance > 0" class="text-xs text-ink-3">{{ t('estatePage.succession.split', { estate: formatAmount(toDisplay(result.estate)), insurance: formatAmount(toDisplay(result.insurance)) }) }}</dd>
        </div>
        <div class="rounded-lg bg-wash p-4">
          <dt class="text-sm text-ink-2">{{ t('estatePage.succession.tax') }}</dt>
          <dd class="mt-1 text-2xl font-semibold tabular-nums text-ink" data-testid="estate-total-tax">{{ formatAmount(toDisplay(result.tax)) }}</dd>
          <dd class="text-xs text-ink-3">{{ t('estatePage.succession.rate', { rate: percent(result.rate) }) }}</dd>
        </div>
        <div class="rounded-lg bg-wash p-4">
          <dt class="text-sm text-ink-2">{{ t('estatePage.succession.net') }}</dt>
          <dd class="mt-1 text-2xl font-semibold tabular-nums text-ink">{{ formatAmount(toDisplay(result.net)) }}</dd>
        </div>
      </dl>

      <!-- Par héritier -->
      <div class="overflow-x-auto border-t border-line">
        <table class="w-full min-w-[44rem] border-collapse text-sm" data-testid="estate-heirs">
          <caption class="sr-only">{{ t('estatePage.succession.caption') }}</caption>
          <thead>
            <tr class="border-b border-line-strong text-left text-xs font-semibold text-ink-3">
              <th scope="col" class="px-4 py-3 sm:px-6">{{ t('estatePage.succession.heir') }}</th>
              <th scope="col" class="px-3 py-3">{{ t('estatePage.succession.what') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.succession.received') }}</th>
              <th v-if="result.insurance > 0" scope="col" class="px-3 py-3 text-right">{{ t('estatePage.succession.insurance') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.succession.allowance') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.succession.heirTax') }}</th>
              <th scope="col" class="px-3 py-3 text-right">{{ t('estatePage.succession.heirRate') }}</th>
              <th scope="col" class="px-4 py-3 text-right sm:px-6">{{ t('estatePage.succession.heirNet') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="heir in result.heirs" :key="heir.key" class="border-b border-line last:border-b-0">
              <th scope="row" class="px-4 py-2.5 text-left font-medium text-ink sm:px-6">{{ heirName(heir) }}</th>
              <td class="px-3 py-2.5 text-ink-2">{{ heirWhat(heir) }}</td>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(toDisplay(heir.received)) }}</td>
              <td v-if="result.insurance > 0" class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(toDisplay(heir.insurance)) }}</td>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink-2">{{ heir.allowance === null ? t('estatePage.succession.exempt') : formatAmount(toDisplay(heir.allowance)) }}</td>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink">{{ formatAmount(toDisplay(heir.tax)) }}</td>
              <td class="px-3 py-2.5 text-right tabular-nums text-ink-2">{{ percent(heir.rate) }}</td>
              <td class="px-4 py-2.5 text-right tabular-nums font-semibold text-ink sm:px-6">{{ formatAmount(toDisplay(heir.net)) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Ce que le calcul suppose -->
      <ul class="space-y-1 border-t border-line px-4 py-4 text-sm text-ink-2 sm:px-6" data-testid="estate-notes">
        <li v-for="note in notes" :key="note">{{ note }}</li>
      </ul>
    </template>

    <!-- Droits selon le nombre d'enfants -->
    <div v-if="chartRows && isChartVisible('models-estate-children')" class="border-t border-line p-4 sm:p-6" data-testid="estate-children-chart">
      <p class="text-sm font-medium text-ink">{{ t('estatePage.children.title') }}</p>
      <p class="mt-1 max-w-3xl text-sm text-ink-3">{{ t('estatePage.children.lead') }}</p>
      <BaseChart class="mt-2" :option="chartOption" :height="300" :label="chartSummary" />
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseChart from '../charts/BaseChart.vue'
import { useTheme } from '../../composables/useTheme.js'
import { taxByChildren } from '../../lib/estate.js'
import { rule } from '../../lib/estateRules.js'
import { estateChildrenOption } from '../../lib/charts/estate.js'
import { formatAmount, formatDecimal, percent } from '../../lib/format.js'
import { isChartVisible } from '../../lib/hiddenCharts.js'
import { chartInk } from '../../lib/palette.js'

const props = defineProps({
  params: { type: Object, required: true },
  result: { type: Object, required: true },
  toDisplay: { type: Function, required: true },
  wealth: { type: Number, required: true },
  share: { type: Number, default: 100 },
})

const { t } = useI18n()
const theme = useTheme()

const result = computed(() => props.result)

const lead = computed(() =>
  props.share === 100
    ? t('estatePage.succession.lead', { wealth: formatAmount(props.wealth) })
    : t('estatePage.succession.leadShare', { wealth: formatAmount(props.wealth), share: formatDecimal(props.share), estate: formatAmount(props.toDisplay(props.params.estate)) }),
)

function heirName(heir) {
  if (heir.kind !== 'child') return t(`estatePage.heirs.${heir.kind}`)
  const child = props.params.children[heir.index]
  const name = t('estatePage.family.child', { n: heir.index + 1 })
  return typeof child?.birthYear === 'number' ? `${name} (${child.birthYear})` : name
}

/** « 1/4 en pleine propriété », « Usufruit de tout », « Nue-propriété », « Pleine propriété ». */
function heirWhat(heir) {
  const dev = result.value.devolution
  if (heir.kind === 'child') return dev.children.bare ? t('estatePage.what.bare') : t('estatePage.what.full')
  if (!heir.share) return t('estatePage.what.insuranceOnly')
  if (dev.spouse.usufruct && dev.spouse.full) return t('estatePage.what.mixed')
  if (dev.spouse.usufruct) return t('estatePage.what.usufruct')
  return t('estatePage.what.share', { share: percent(dev.spouse.full) })
}

const notes = computed(() => {
  const r = result.value
  const list = []
  if (r.cut > 0) list.push(t('estatePage.notes.residence', { residence: formatAmount(props.toDisplay(r.residence)), rate: percent(r.cutRate), cut: formatAmount(props.toDisplay(r.cut)) }))
  else if (r.residence > 0) list.push(t('estatePage.notes.noResidenceCut'))
  if (r.dutreilCut > 0) list.push(t('estatePage.notes.dutreil', { value: formatAmount(props.toDisplay(r.dutreil)), rate: percent(r.dutreilCut / r.dutreil), cut: formatAmount(props.toDisplay(r.dutreilCut)) }))
  if (r.insurance > 0) list.push(r.insuranceTax > 0 ? t('estatePage.notes.insurance', { tax: formatAmount(props.toDisplay(r.insuranceTax)) }) : t('estatePage.notes.insuranceFree'))
  if (r.usufruct > 0) list.push(t('estatePage.notes.usufruct', { age: props.params.spouseAge, share: percent(r.usufruct) }))
  if (r.devolution.note) list.push(t(`estatePage.notes.${r.devolution.note}`))
  if (props.params.children.some((child) => child.disabled)) list.push(t('estatePage.notes.disabled', { amount: formatAmount(props.toDisplay(rule('fr.disabled.allowance', { date: props.params.today, proposed: props.params.proposed }))) }))
  list.push(t('estatePage.notes.furniture'))
  list.push(t('estatePage.notes.declared'))
  return list
})

// Graphique : la même succession avec 1 à 5 enfants, montants dans la devise d'affichage
const chartRows = computed(() => {
  if (!(props.params.estate > 0)) return null
  const rows = taxByChildren(props.params)
  if (rows.every((row) => row.tax === null)) return null
  return rows.map((row) => ({ ...row, tax: row.tax === null ? null : props.toDisplay(row.tax), perChild: row.perChild === null ? null : props.toDisplay(row.perChild) }))
})
const ink = computed(() => chartInk(theme.isDark.value ? 'dark' : 'light'))
const chartOption = computed(() => estateChildrenOption(chartRows.value, props.params.children.length, ink.value))
const chartSummary = computed(() => {
  const rows = chartRows.value
  const first = rows[0]
  const last = rows[rows.length - 1]
  return t('estatePage.children.summary', { one: formatAmount(first.tax ?? 0), five: formatAmount(last.tax ?? 0) })
})
</script>
