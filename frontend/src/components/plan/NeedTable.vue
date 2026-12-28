<!--
  Your plan, phase de consommation : quelques années du besoin en monnaie courante (après inflation), ce que la pension en paie
  et ce qui est pris sur ton capital (needTable de lib/lifePlan.js).
-->
<template>
  <div v-if="rows.length" data-testid="plan-need">
    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-sm">
        <thead class="border-b border-line-strong text-xs text-ink-3">
          <tr>
            <th scope="col" class="py-2 pr-2 text-left font-medium">{{ t('lifePlan.need.year') }}</th>
            <th scope="col" class="py-2 pr-2 text-right font-medium">{{ t('lifePlan.need.need') }}</th>
            <th scope="col" class="py-2 pr-2 text-right font-medium">{{ t('lifePlan.need.pension') }}</th>
            <th scope="col" class="py-2 text-right font-medium">{{ t('lifePlan.need.taken') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.year" class="border-b border-line tabular-nums">
            <th scope="row" class="py-1.5 pr-2 text-left font-medium text-ink">{{ row.year }}</th>
            <td class="py-1.5 pr-2 text-right text-ink-2">{{ row.need > 0 ? formatAmount(row.need) : '–' }}</td>
            <td class="py-1.5 pr-2 text-right text-ink-2">{{ row.pension > 0 ? formatAmount(row.pension) : '–' }}</td>
            <td class="py-1.5 text-right font-semibold text-ink">{{ row.need > 0 ? formatAmount(row.taken) : '–' }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="mt-1 text-xs text-ink-3">{{ t('lifePlan.need.note') }}</p>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePlanFlows } from '../../composables/usePlanFlows.js'
import { usePlan } from '../../composables/usePlan.js'
import { formatAmount } from '../../lib/format.js'
import { needTable } from '../../lib/lifePlan.js'

const { t } = useI18n()
const { current } = usePlan()
const { thisYear, dates, retired, need } = usePlanFlows()

const rows = computed(() =>
  need.value > 0
    ? needTable({
        need: need.value,
        pensionYearly: retired.value.monthly * 12,
        withdrawalStart: dates.value.withdrawalStart,
        retirementYear: retired.value.year,
        lastYear: dates.value.lastYear,
        thisYear,
        inflation: current.value.inflation,
      })
    : [],
)
</script>
