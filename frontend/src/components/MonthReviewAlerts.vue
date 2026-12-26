<!--
  Month review : les alertes du mois choisi (lib/monthReviewAlerts.js), dans la même liste que celles d'Annual review
  (components/AlertList.vue). Une alerte fix: mène à Sheet. Sur le mois le plus récent (`current`), la liste commence par
  ce qui se voit dans tes positions d'aujourd'hui (lib/monthAlerts.js), avec un bouton « Vu » qui masque l'alerte jusqu'au
  mois suivant (lib/alertsSeen.js) sauf si elle s'aggrave. Dessous, « Ce qui est vérifié », replié, dit les règles et les
  seuils.
-->
<template>
  <AlertList
    :title="t('monthReview.alerts.title')"
    :lead="t('monthReview.alerts.lead')"
    :none="t('monthReview.alerts.none')"
    :alerts="alerts"
    title-id="titre-mois-alertes"
    testid="review-alert"
    @seen="markAlertSeen($event, thisMonth)"
  >
    <p v-if="seen.length" class="border-t border-line px-4 py-3 text-sm sm:px-6">
      <button type="button" class="font-semibold text-accent underline underline-offset-4 hover:text-accent-hover" data-testid="month-alerts-forget" @click="forgetSeenAlerts">
        {{ t('monthAlerts.showSeen', { count: seen.length }, seen.length) }}
      </button>
    </p>
    <details class="border-t border-line px-4 py-3 text-sm text-ink-3 sm:px-6" data-testid="review-alerts-checks">
      <summary class="cursor-pointer select-none hover:text-ink">{{ t('monthAlerts.checksTitle') }}</summary>
      <dl class="mt-2 space-y-2">
        <div v-for="tag in ['fix', 'warn', 'info']" :key="tag">
          <dt><code class="font-mono font-semibold text-ink-2">{{ tag }}:</code> {{ t(`monthAlerts.tags.${tag}`) }}</dt>
          <dd>
            <ul class="mt-0.5 list-disc space-y-0.5 pl-5">
              <li v-for="check in checks(tag)" :key="check">{{ check }}</li>
            </ul>
          </dd>
        </div>
      </dl>
      <p class="mt-2">{{ t('monthReview.alerts.checksNote', LIMITS) }}</p>
      <p v-if="current" class="mt-2">{{ t('monthAlerts.checksNote', NOW_LIMITS) }}</p>
    </details>
  </AlertList>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AlertList from './AlertList.vue'
import { tList } from '../i18n/index.js'
import { MENU_NAMES } from '../i18n/menu.js'
import { forgetSeenAlerts, isAlertSeen, markAlertSeen } from '../lib/alertsSeen.js'
import { formatAmount, formatAmountChange, formatChange, formatDateLong, formatDecimal, formatMonthKey, percent, percentPrecise } from '../lib/format.js'
import { ALERT_LIMITS, monthAlerts } from '../lib/monthAlerts.js'
import { REVIEW_LIMITS, reviewAlerts } from '../lib/monthReviewAlerts.js'
import { MOVE_LIMITS } from '../lib/priceMoves.js'
import { usageSubtypes } from '../lib/usageWealth.js'

const { t } = useI18n()

const props = defineProps({
  review: { type: Object, required: true }, // bilan du mois (lib/monthReview.js)
  history: { type: Object, required: true },
  inout: { type: Object, default: null },
  portfolio: { type: Object, default: null },
  current: { type: Boolean, default: false }, // le mois le plus récent : les alertes de tes positions s'y ajoutent
  today: { type: String, required: true }, // AAAA-MM-JJ : le versement du mois en cours peut encore arriver
})

const LIMITS = {
  ...REVIEW_LIMITS.contributions,
  ratio: REVIEW_LIMITS.ratio,
  drop: percent(REVIEW_LIMITS.drop),
  minimum: percentPrecise(REVIEW_LIMITS.minimum),
}
const SHEET = { to: '/googlesheet', link: MENU_NAMES.sheet }

/** Pire ou meilleur mois : depuis le dernier qui a fait pire ou mieux, sinon depuis le début des relevés. */
const extreme = (key, { rate, since, count }) =>
  since
    ? t(`monthReview.alerts.${key}`, { since: formatMonthKey(since), rate: formatChange(rate) })
    : t(`monthReview.alerts.${key}Ever`, { count, rate: formatChange(rate) })

const TEXTS = {
  gap: ({ count }) => t('monthReview.alerts.gap', { count }),
  suspect: ({ line }) =>
    t(line.kind === 'price' ? 'monthReview.alerts.price' : `monthAlerts.suspect.${line.kind}`, {
      name: line.name,
      since: formatDateLong(props.review.start.iso),
      amount: line.kind === 'gone' ? formatAmount(Math.abs(line.amount)) : formatAmountChange(line.amount),
      change: line.ratio === null ? '' : formatChange(line.ratio - 1),
    }),
  contribution: () => t('monthReview.alerts.contribution', { month: formatMonthKey(props.review.key) }),
  frozen: ({ names }) => t('monthReview.alerts.frozen', { names: names.join(', '), since: formatDateLong(props.review.start.iso) }),
  move: ({ move }) => t('monthReview.alerts.move', { name: move.label, change: formatChange(move.change), ratio: formatDecimal(move.ratio), usual: percentPrecise(move.usual) }),
  drop: ({ drop }) => t('monthReview.alerts.drop', { name: drop.label, limit: percent(REVIEW_LIMITS.drop), change: formatChange(drop.change), date: formatDateLong(drop.high) }),
  worst: (alert) => extreme('worst', alert),
  best: (alert) => extreme('best', alert),
  milestone: ({ amount }) => t('monthReview.alerts.milestone', { amount: formatAmount(amount) }),
}

// Tes positions d'aujourd'hui, sur le mois le plus récent
const NOW_LIMITS = { ratio: MOVE_LIMITS.ratio, minimum: percentPrecise(ALERT_LIMITS.minimum) }
const thisMonth = new Date().toISOString().slice(0, 7)
const NOW_TEXTS = {
  suspect: ({ line, since }) => ({
    text: t(`monthAlerts.suspect.${line.kind}`, {
      name: line.name,
      since: formatDateLong(since),
      amount: line.kind === 'gone' ? formatAmount(Math.abs(line.amount)) : formatAmountChange(line.amount),
      change: line.ratio === null ? '' : formatChange(line.ratio - 1),
    }),
    ...SHEET,
  }),
  move: ({ move }) => ({
    text: t('monthAlerts.move', { name: move.label, change: formatChange(move.change), days: move.days, ratio: formatDecimal(move.ratio), usual: percentPrecise(move.usual) }),
    to: '/charts/volatility',
    link: MENU_NAMES.volatility,
  }),
  month: ({ driver, since }) => ({
    text: t(driver.total > 0 ? 'monthAlerts.monthUp' : 'monthAlerts.monthDown', {
      name: driver.label,
      gain: formatAmountChange(driver.gain),
      total: formatAmountChange(driver.total),
      since: formatDateLong(since),
    }),
    hash: '#titre-mois-pont',
    link: t('monthAlerts.seeMonth'),
  }),
}
const now = computed(() => {
  if (!props.current || !props.portfolio) return []
  const tables = { portfolio: props.portfolio, history: props.history, inout: props.inout }
  return monthAlerts({ tables, usage: usageSubtypes.value }).alerts.map((alert) => ({ ...alert, ...NOW_TEXTS[alert.key](alert), seenable: true }))
})
const seen = computed(() => now.value.filter((alert) => isAlertSeen(alert, thisMonth)))

const ORDER = ['fix', 'warn', 'info']
// Une même ligne ou un même sous-type ne s'affiche qu'une fois : l'alerte sur tes positions l'emporte (même `id`)
const alerts = computed(() => {
  const known = new Set(now.value.map((alert) => alert.id))
  const month = reviewAlerts(props.review, props.history, props.inout, props.today)
    .filter((alert) => !known.has(alert.id))
    .map((alert) => ({ ...alert, ...(alert.tag === 'fix' ? SHEET : {}), text: TEXTS[alert.key](alert) }))
  const open = now.value.filter((alert) => !isAlertSeen(alert, thisMonth))
  return [...open, ...month].sort((a, b) => ORDER.indexOf(a.tag) - ORDER.indexOf(b.tag))
})
const checks = (tag) => [...(props.current ? tList(`monthAlerts.checks.${tag}`, NOW_LIMITS) : []), ...tList(`monthReview.alerts.checks.${tag}`, LIMITS)]
</script>
