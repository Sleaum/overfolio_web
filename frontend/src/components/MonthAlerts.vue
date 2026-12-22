<!--
  Snapshot, en tête de page : les alertes du mois (lib/monthAlerts.js), chacune avec un lien vers l'endroit où agir.
  Sans alerte, une ligne le dit et rappelle ce qui est vérifié. Masquable pour tous (Visibility, snapshot-alerts).
-->
<template>
  <section aria-labelledby="titre-alertes" class="rounded-xl border border-line bg-paper shadow-soft" data-testid="month-alerts">
    <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3 sm:px-6">
      <h2 id="titre-alertes" class="text-h3 text-ink">{{ t('monthAlerts.title') }}</h2>
      <p class="text-sm text-ink-3">{{ t('monthAlerts.checks', LIMITS) }}</p>
    </div>
    <p v-if="!alerts.length" class="px-4 py-4 text-ink-2 sm:px-6" data-testid="month-alerts-none">{{ t('monthAlerts.none') }}</p>
    <ul v-else class="divide-y divide-line">
      <li v-for="alert in alerts" :key="alert.key" class="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 sm:px-6" :data-testid="`alert-${alert.key}`">
        <span class="h-2 w-2 shrink-0 translate-y-[-1px] rounded-full bg-danger" aria-hidden="true"></span>
        <span class="min-w-0 flex-1 text-ink">{{ alert.text }}</span>
        <a
          v-if="alert.hash"
          :href="alert.hash"
          class="shrink-0 text-sm font-semibold text-accent underline underline-offset-4 hover:text-accent-hover"
          >{{ alert.link }}</a
        >
        <router-link
          v-else
          :to="alert.to"
          class="shrink-0 text-sm font-semibold text-accent underline underline-offset-4 hover:text-accent-hover"
          >{{ alert.link }}</router-link
        >
      </li>
    </ul>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { MENU_NAMES } from '../i18n/menu.js'
import { amountMode } from '../lib/amounts.js'
import { formatDecimal, percent } from '../lib/format.js'
import { modelTarget } from '../lib/modelTarget.js'
import { ALERT_LIMITS, monthAlerts } from '../lib/monthAlerts.js'
import { usageSubtypes } from '../lib/usageWealth.js'

const { t } = useI18n()

const props = defineProps({
  tables: { type: Object, required: true }, // { portfolio, history, inout, budget } : données de l'API (null si absente)
})

const LIMITS = {
  points: ALERT_LIMITS.gapPoints,
  months: ALERT_LIMITS.months,
  line: percent(ALERT_LIMITS.line),
  days: ALERT_LIMITS.syncDays,
}

const alerts = computed(() =>
  monthAlerts({ tables: props.tables, target: modelTarget.value, usage: usageSubtypes.value, mode: amountMode.value }).map((alert) => {
    switch (alert.key) {
      case 'gap':
        return { ...alert, text: t('monthAlerts.gap', { points: LIMITS.points, items: alert.items.join(', ') }), hash: '#titre-cible', link: t('monthAlerts.seeGap') }
      case 'cash':
        return { ...alert, text: t('monthAlerts.cash', { months: formatDecimal(alert.months), limit: LIMITS.months }), to: '/charts/budget', link: MENU_NAMES.budget }
      case 'line':
        return {
          ...alert,
          text: t('monthAlerts.line', { limit: LIMITS.line, lines: alert.lines.map((line) => `${line.name} ${percent(line.share)}`).join(', ') }),
          to: '/charts/envelopes',
          link: MENU_NAMES.envelopes,
        }
      case 'sync':
        return { ...alert, text: t('monthAlerts.sync', { days: alert.days }), to: '/googlesheet', link: MENU_NAMES.sheet }
      case 'debt':
        return { ...alert, text: t('monthAlerts.debt', { names: alert.names.join(', ') }), to: '/googlesheet', link: MENU_NAMES.sheet }
      default:
        return {
          ...alert,
          text: t('monthAlerts.invalid', { tables: alert.tables.map((item) => `${item.table} (${item.count})`).join(', ') }),
          to: '/googlesheet',
          link: MENU_NAMES.sheet,
        }
    }
  }),
)
</script>
