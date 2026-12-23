<!--
  Snapshot, en tête de page : les alertes du mois (lib/monthAlerts.js). Chacune commence par un en-tête comme ceux des
  commits git, fix: (donnée à corriger), warn: (décision à prendre) ou info: (bon à savoir), et finit par un lien vers
  l'endroit où agir et un bouton « Vu », qui la masque jusqu'au mois suivant (lib/alertsSeen.js) sauf si elle s'aggrave.
  Cinq alertes au plus, les autres se déplient. Sans alerte, une ligne le dit. « Ce qui est vérifié » déplie la liste des
  contrôles. Masquable pour tous (Visibility, snapshot-alerts).
-->
<template>
  <section aria-labelledby="titre-alertes" class="rounded-xl border border-line bg-paper shadow-soft" data-testid="month-alerts">
    <div class="border-b border-line px-4 py-4 sm:px-6">
      <h2 id="titre-alertes" class="text-h3 text-ink">{{ t('monthAlerts.title') }}</h2>
      <p v-if="when" class="mt-1 text-sm text-ink-3" data-testid="month-alerts-when">{{ when }}</p>
    </div>

    <p v-if="!open.length" class="px-4 py-4 text-ink-2 sm:px-6" data-testid="month-alerts-none">
      {{ seen.length ? t('monthAlerts.noneNew') : t('monthAlerts.none') }}
    </p>
    <ul v-else class="divide-y divide-line">
      <li v-for="alert in shown" :key="alert.id" class="px-4 py-3 sm:flex sm:items-baseline sm:gap-4 sm:px-6" :data-testid="`alert-${alert.key}`">
        <p class="min-w-0 flex-1 break-words text-ink">
          <code class="mr-1 font-mono text-sm font-semibold" :class="TAG_COLORS[alert.tag]" :title="t(`monthAlerts.tags.${alert.tag}`)">{{ alert.tag }}:</code>
          <span class="sr-only">{{ t(`monthAlerts.tags.${alert.tag}`) }}.</span>
          {{ alert.text }}
        </p>
        <p class="mt-1 flex shrink-0 items-baseline gap-4 text-sm sm:mt-0">
          <a v-if="alert.hash" :href="alert.hash" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ alert.link }}</a>
          <router-link v-else :to="alert.to" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{{ alert.link }}</router-link>
          <button
            type="button"
            class="text-ink-3 underline-offset-4 hover:text-ink hover:underline"
            :title="t('monthAlerts.seenHint')"
            :aria-label="t('monthAlerts.seenLabel', { alert: alert.text })"
            @click="markAlertSeen(alert, month)"
          >
            {{ t('monthAlerts.seen') }}
          </button>
        </p>
      </li>
    </ul>

    <div class="flex flex-wrap gap-x-6 gap-y-2 border-t border-line px-4 py-3 text-sm text-ink-3 sm:px-6">
      <button v-if="open.length > ALERTS_SHOWN" type="button" :class="FOOT_BUTTON" :aria-expanded="all" @click="all = !all">
        {{ all ? t('monthAlerts.less') : t('monthAlerts.more', { count: open.length - ALERTS_SHOWN }, open.length - ALERTS_SHOWN) }}
      </button>
      <button v-if="seen.length" type="button" :class="FOOT_BUTTON" data-testid="month-alerts-forget" @click="forgetSeenAlerts">
        {{ t('monthAlerts.showSeen', { count: seen.length }, seen.length) }}
      </button>
      <details class="w-full" data-testid="month-alerts-checks">
        <summary class="cursor-pointer select-none hover:text-ink">{{ t('monthAlerts.checksTitle') }}</summary>
        <dl class="mt-2 space-y-2">
          <div v-for="tag in ['fix', 'warn', 'info']" :key="tag">
            <dt>
              <code class="font-mono font-semibold" :class="TAG_COLORS[tag]">{{ tag }}:</code> {{ t(`monthAlerts.tags.${tag}`) }}
            </dt>
            <dd>
              <ul class="mt-0.5 list-disc space-y-0.5 pl-5">
                <li v-for="check in tList(`monthAlerts.checks.${tag}`, LIMITS)" :key="check">{{ check }}</li>
              </ul>
            </dd>
          </div>
        </dl>
        <p class="mt-2">{{ t('monthAlerts.checksNote', LIMITS) }}</p>
      </details>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { tList } from '../i18n/index.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { forgetSeenAlerts, isAlertSeen, markAlertSeen } from '../lib/alertsSeen.js'
import { formatAmount, formatAmountChange, formatChange, formatDateLong, formatDecimal, formatMonthYear, percent, percentPrecise } from '../lib/format.js'
import { modelTarget } from '../lib/modelTarget.js'
import { ALERTS_SHOWN, ALERT_LIMITS, monthAlerts } from '../lib/monthAlerts.js'
import { MOVE_LIMITS } from '../lib/priceMoves.js'
import { usageSubtypes } from '../lib/usageWealth.js'

const { t } = useI18n()

const props = defineProps({
  tables: { type: Object, required: true }, // { portfolio, history, inout, budget } : données de l'API (null si absente)
})

const TAG_COLORS = { fix: 'text-danger', warn: 'text-warning', info: 'text-accent' }
const FOOT_BUTTON = 'font-semibold text-accent underline underline-offset-4 hover:text-accent-hover'
const LIMITS = {
  points: ALERT_LIMITS.gapPoints,
  months: ALERT_LIMITS.months,
  days: ALERT_LIMITS.syncDays,
  lag: ALERT_LIMITS.lagDays,
  ratio: MOVE_LIMITS.ratio,
  drop: percent(MOVE_LIMITS.drop),
  minimum: percentPrecise(ALERT_LIMITS.minimum),
}

const today = new Date()
const month = today.toISOString().slice(0, 7)

const result = computed(() => monthAlerts({ tables: props.tables, target: modelTarget.value, usage: usageSubtypes.value, today }))
const when = computed(() => {
  const { asOf, since } = result.value
  if (!asOf) return ''
  return since ? t('monthAlerts.when', { date: formatDateLong(asOf), since: formatDateLong(since) }) : t('monthAlerts.whenAlone', { date: formatDateLong(asOf) })
})

const SHEET = { to: '/googlesheet', link: MENU_NAMES.sheet }
// « 1,7 point », « 2 points » : le français compte au pluriel à partir de 2
const side = (points) => {
  const size = Math.round(Math.abs(points) * 10) / 10
  return t(points > 0 ? 'monthAlerts.above' : 'monthAlerts.below', { points: formatDecimal(size) }, size < 2 ? 1 : 2)
}

/** Texte et lien de chaque alerte. */
const TEXTS = {
  sync: ({ tables }) => ({ text: t('monthAlerts.sync', { tables: tables.map((item) => t('monthAlerts.syncTable', { table: item.name, days: item.days })).join(', ') }), ...SHEET }),
  positions: ({ days, date }) => ({ text: t('monthAlerts.positions', { days, date: formatDateLong(date) }), ...SHEET }),
  suspect: ({ line, since }) => ({
    text: t(`monthAlerts.suspect.${line.kind}`, {
      name: line.name,
      since: formatDateLong(since),
      amount: line.kind === 'gone' ? formatAmount(Math.abs(line.amount)) : formatAmountChange(line.amount),
      change: line.ratio === null ? '' : formatChange(line.ratio - 1),
    }),
    ...SHEET,
  }),
  debt: ({ names }) => ({ text: t('monthAlerts.debt', { names: names.join(', ') }), ...SHEET }),
  invalid: ({ tables }) => ({ text: t('monthAlerts.invalid', { tables: tables.map((item) => `${item.table} (${item.count})`).join(', ') }), ...SHEET }),
  cash: ({ months }) => ({ text: t('monthAlerts.cash', { months: formatDecimal(months), limit: LIMITS.months }), to: '/charts/budget', link: MENU_NAMES.budget }),
  move: ({ move }) => ({
    text: t('monthAlerts.move', { name: move.label, change: formatChange(move.change), days: move.days, ratio: formatDecimal(move.ratio), usual: percentPrecise(move.usual) }),
    to: '/charts/volatility',
    link: MENU_NAMES.volatility,
  }),
  drop: ({ drop }) => ({
    text: t('monthAlerts.drop', { name: drop.label, change: percent(Math.abs(drop.change)), date: formatMonthYear(drop.high), amount: formatAmountChange(drop.gain) }),
    to: '/charts/volatility',
    link: MENU_NAMES.volatility,
  }),
  gap: ({ gap, since }) => ({
    text: `${t('monthAlerts.gap', { name: gap.label, now: side(gap.now), before: side(gap.before), since: formatDateLong(since) })} ${t(`monthAlerts.gapCause.${gap.cause}`)}`,
    hash: '#titre-cible',
    link: t('monthAlerts.seeGap'),
  }),
  month: ({ driver, since }) => ({
    text: t(driver.total > 0 ? 'monthAlerts.monthUp' : 'monthAlerts.monthDown', {
      name: driver.label,
      gain: formatAmountChange(driver.gain),
      total: formatAmountChange(driver.total),
      since: formatDateLong(since),
    }),
    hash: '#titre-pont',
    link: t('monthAlerts.seeMonth'),
  }),
}

const alerts = computed(() => result.value.alerts.map((alert) => ({ ...alert, ...TEXTS[alert.key](alert) })))
const seen = computed(() => alerts.value.filter((alert) => isAlertSeen(alert, month)))
const open = computed(() => alerts.value.filter((alert) => !isAlertSeen(alert, month)))
const all = ref(false)
const shown = computed(() => (all.value ? open.value : open.value.slice(0, ALERTS_SHOWN)))
</script>
